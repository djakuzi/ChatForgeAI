'use strict';

// Version 3 fences legacy writers and adds a content-free atomic cleanup receipt.
function createOrchestratorLegacySource({
  authorize,
  databaseApi = indexedDB,
  keyRange = IDBKeyRange,
  snapshotByteLimit = 32 * 1024 * 1024,
}) {
  const name = 'auto-continue-orchestrator';
  const stores = ['projects', 'tasks', 'summaries'];
  const metadata = 'migration';
  const transactionStores = [...stores, metadata];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!Number.isSafeInteger(snapshotByteLimit) || snapshotByteLimit <= 0)
    throw Error('Invalid Orchestrator snapshot limit');
  const encoder = new TextEncoder();

  async function check() {
    if ((await authorize()) !== true) throw Error('Orchestrator source access not authorized');
  }

  function open() {
    return new Promise((resolve, reject) => {
      const request = databaseApi.open(name, 3);
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(Error('Close legacy Orchestrator tabs before migration'));
      };
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = (event) => {
        if (blocked || ![0, 1, 2].includes(event.oldVersion)) {
          request.transaction.abort();
          return;
        }
        if (event.oldVersion === 0) {
          const db = request.result;
          db.createObjectStore('projects', { keyPath: 'id' });
          db.createObjectStore('tasks', { keyPath: 'id' });
          db.createObjectStore('summaries', { keyPath: 'id' }).createIndex(
            'projectId',
            'projectId',
          );
        }
        request.result.createObjectStore(metadata);
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        if (blocked) {
          db.close();
          return;
        }
        if (
          db.objectStoreNames.length !== transactionStores.length ||
          transactionStores.some((key) => !db.objectStoreNames.contains(key))
        ) {
          db.close();
          reject(Error('Unknown legacy Orchestrator schema'));
          return;
        }
        resolve(db);
      };
    });
  }

  async function run(mode, action) {
    await check();
    const db = await open();
    try {
      await check();
      const result = await new Promise((resolve, reject) => {
        const tx = db.transaction(transactionStores, mode, { durability: 'strict' });
        let result;
        let failure;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(failure || tx.error || Error('Legacy transaction aborted'));
        function abort(error) {
          failure = error;
          tx.abort();
        }
        try {
          for (const key of stores) {
            if (tx.objectStore(key).keyPath !== 'id')
              throw Error('Unknown legacy Orchestrator key path');
          }
          action(tx, (value) => (result = value), abort);
        } catch (error) {
          abort(error);
        }
      });
      await check();
      return result;
    } finally {
      db.close();
    }
  }

  return Object.freeze({
    cleanupReceipt() {
      return run('readonly', (tx, finish) => {
        const request = tx.objectStore(metadata).get('cleanup');
        request.onsuccess = () => finish(request.result === true);
      });
    },
    // Exclusive lower bound prevents duplicates between pages. Stop at a row count
    // or a byte target; a single large record is still returned to guarantee progress.
    page(kind, after = null, limit = 16, byteTarget = 4 * 1024 * 1024) {
      if (
        !stores.includes(kind) ||
        (after !== null && (typeof after !== 'string' || !after || after.length > 100)) ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100 ||
        !Number.isSafeInteger(byteTarget) ||
        byteTarget < 1 ||
        byteTarget > 16 * 1024 * 1024
      )
        throw Error('Invalid Orchestrator source page');
      return run('readonly', (tx, finish, abort) => {
        const rows = [];
        let bytes = 0;
        const request = tx
          .objectStore(kind)
          .openCursor(after === null ? null : keyRange.lowerBound(after, true));
        request.onsuccess = () => {
          try {
            const cursor = request.result;
            if (!cursor) {
              finish({ rows, next: null });
              return;
            }
            const value = cursor.value;
            if (
              typeof cursor.primaryKey !== 'string' ||
              !cursor.primaryKey ||
              cursor.primaryKey.length > 100 ||
              value?.id !== cursor.primaryKey
            )
              throw Error('Invalid legacy Orchestrator record key');
            const size = encoder.encode(JSON.stringify(value)).byteLength;
            if (rows.length && bytes + size > byteTarget) {
              finish({ rows, next: rows.at(-1).id });
              return;
            }
            rows.push(value);
            bytes += size;
            if (rows.length >= limit || bytes >= byteTarget) {
              finish({ rows, next: value.id });
              return;
            }
            cursor.continue();
          } catch (error) {
            abort(error);
          }
        };
      });
    },
    snapshot() {
      return run('readonly', (tx, finish, abort) => {
        const result = { projects: [], tasks: [], summaries: [] };
        let remaining = stores.length;
        let bytes = 0;
        let failed = false;
        for (const key of stores) {
          const request = tx.objectStore(key).openCursor();
          request.onsuccess = () => {
            if (failed) return;
            try {
              const cursor = request.result;
              if (cursor) {
                bytes += encoder.encode(JSON.stringify(cursor.value)).byteLength;
                if (bytes > snapshotByteLimit)
                  throw Error('Orchestrator snapshot exceeds safe migration limit');
                result[key].push(cursor.value);
                cursor.continue();
                return;
              }
              if (--remaining === 0) finish(result);
            } catch (error) {
              failed = true;
              abort(error);
            }
          };
        }
      });
    },
    // A pending IDB request keeps the strict transaction alive while WebCrypto runs.
    // The continuation always executes in an IDB callback, never in the crypto promise.
    async clearHashed(expected, beforeClear, hashRow) {
      await beforeClear();
      return run('readwrite', (tx, finish, abort) => {
        const expectedRows = new Map();
        for (const kind of stores) {
          const rows = expected[kind];
          if (!Array.isArray(rows)) throw Error('Invalid expected legacy hashes');
          const map = new Map();
          for (const row of rows) {
            if (
              typeof row?.id !== 'string' ||
              !row.id ||
              row.id.length > 100 ||
              !/^[0-9a-f]{64}$/.test(row.hash) ||
              map.has(row.id)
            )
              throw Error('Invalid expected legacy hashes');
            map.set(row.id, row.hash);
          }
          expectedRows.set(kind, map);
        }
        let failed = false;
        function fail(error) {
          if (failed) return;
          failed = true;
          abort(error);
        }

        function whileActive(store, action, resume) {
          let settled = false;
          let value;
          let error;
          Promise.resolve()
            .then(action)
            .then(
              (result) => {
                value = result;
                settled = true;
              },
              (reason) => {
                error = reason || Error('Legacy hash verification failed');
                settled = true;
              },
            );
          function pump() {
            if (failed) return;
            try {
              const request = store.getKey('__migration_keepalive__');
              request.onsuccess = () => {
                if (failed) return;
                try {
                  if (!settled) pump();
                  else if (error) fail(error);
                  else resume(value);
                } catch (failure) {
                  fail(failure);
                }
              };
            } catch (failure) {
              fail(failure);
            }
          }
          pump();
        }

        function scan(index) {
          if (index === stores.length) {
            whileActive(tx.objectStore(stores[0]), beforeClear, () => {
              for (const kind of stores) tx.objectStore(kind).clear();
              tx.objectStore(metadata).put(true, 'cleanup');
              finish(true);
            });
            return;
          }
          const kind = stores[index];
          const store = tx.objectStore(kind);
          const hashes = expectedRows.get(kind);
          const request = store.openCursor();
          request.onsuccess = () => {
            if (failed) return;
            try {
              const cursor = request.result;
              if (!cursor) {
                if (hashes.size) throw Error('Legacy Orchestrator source changed during cleanup');
                scan(index + 1);
                return;
              }
              const id = cursor.primaryKey;
              if (!hashes.has(id) || cursor.value?.id !== id)
                throw Error('Legacy Orchestrator source changed during cleanup');
              const row = cursor.value;
              whileActive(
                store,
                async () => {
                  await beforeClear();
                  return hashRow(row);
                },
                (hash) => {
                  if (hash !== hashes.get(id))
                    throw Error('Legacy Orchestrator source changed during cleanup');
                  hashes.delete(id);
                  cursor.continue();
                },
              );
            } catch (error) {
              fail(error);
            }
          };
        }
        scan(0);
      });
    },
    async clearVerified(expected, beforeClear) {
      // No async work inside the IDB transaction; every comparison and clear happens
      // while the same readwrite transaction holds all three stores.
      await beforeClear();
      return run('readwrite', (tx, finish, abort) => {
        const expectedRows = new Map(
          stores.map((key) => [key, new Map(expected[key].map((row) => [row.id, row]))]),
        );
        let remaining = stores.length;
        let failed = false;
        for (const key of stores) {
          const rows = expectedRows.get(key);
          if (rows.size !== expected[key].length) throw Error('Duplicate expected legacy record');
          const request = tx.objectStore(key).openCursor();
          request.onsuccess = () => {
            if (failed) return;
            try {
              const cursor = request.result;
              if (cursor) {
                if (
                  !rows.has(cursor.primaryKey) ||
                  !same(rows.get(cursor.primaryKey), cursor.value)
                )
                  throw Error('Legacy Orchestrator source changed during cleanup');
                rows.delete(cursor.primaryKey);
                cursor.continue();
                return;
              }
              if (rows.size) throw Error('Legacy Orchestrator source changed during cleanup');
              if (--remaining === 0) {
                for (const store of stores) tx.objectStore(store).clear();
                finish(true);
              }
            } catch (error) {
              failed = true;
              abort(error);
            }
          };
        }
      });
    },
  });
}
