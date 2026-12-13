'use strict';

// Trusted-context API only. Consent changes and future migrations must use the same lock.
/**
 * @param {import('./type').VaultKeyRepository} keyRepository
 * @param {() => boolean | Promise<boolean>} authorize
 * @param {IDBFactory} [databaseApi]
 * @param {import('./type').VaultLockApi} [lockApi]
 * @returns {import('./type').SecureStorage}
 */
function createSecureStorage(
  keyRepository,
  authorize,
  databaseApi = indexedDB,
  lockApi = navigator.locks,
) {
  const database = 'auto-continue-vault-data';
  const storeName = 'vault';
  const version = 1;
  const writeLimit = 1000000;

  /** @returns {Promise<IDBDatabase>} */
  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = databaseApi.open(database, version);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        blocked = true;
        reject(Error('Vault data database blocked'));
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        if (blocked) db.close();
        else resolve(db);
      };
    });
  }

  /**
   * @template T
   * @param {IDBDatabase} db
   * @param {IDBTransactionMode} mode
   * @param {(store: IDBObjectStore) => () => T} action
   * @returns {Promise<T>}
   */
  function transaction(db, mode, action) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode, { durability: 'strict' });
      /** @type {(() => T) | undefined} */
      let result;
      /** @type {unknown} */
      let failure;
      tx.oncomplete = () => {
        if (!result) reject(Error('Vault transaction result missing'));
        else resolve(result());
      };
      tx.onabort = () => reject(failure || tx.error || Error('Vault data transaction aborted'));
      try {
        result = action(tx.objectStore(storeName));
      } catch (error) {
        failure = error;
        tx.abort();
      }
    });
  }

  /**
   * @param {IDBDatabase} db
   * @param {string} key
   * @returns {Promise<unknown>}
   */
  const read = (db, key) =>
    transaction(db, 'readonly', (store) => {
      const request = store.get(key);
      return () => request.result;
    });
  /**
   * @param {IDBDatabase} db
   * @param {string} key
   * @param {unknown} value
   */
  const put = (db, key, value) =>
    transaction(db, 'readwrite', (store) => {
      store.put(value, key);
      return () => undefined;
    });

  async function checkConsent() {
    if ((await authorize()) !== true) throw Error('Vault access not authorized');
  }

  /**
   * @template T
   * @param {(db: IDBDatabase) => Promise<T>} action
   * @returns {Promise<T>}
   */
  async function exclusive(action) {
    return lockApi.request('auto-continue-vault-storage', async () => {
      await checkConsent();
      const db = await openDatabase();
      try {
        return await action(db);
      } finally {
        db.close();
      }
    });
  }

  /**
   * @param {IDBDatabase} db
   * @returns {Promise<import('./type').VaultMetadata | null>}
   */
  async function state(db) {
    const { meta: input, count } = await transaction(db, 'readonly', (store) => {
      const header = store.get('meta');
      const size = store.count();
      return () => ({ meta: /** @type {unknown} */ (header.result), count: size.result });
    });
    if (input === undefined && count === 0) return null;
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw Error('Vault metadata missing or incompatible');
    const meta = /** @type {Record<string, unknown>} */ (input);
    if (meta.version !== version) throw Error('Vault metadata missing or incompatible');
    if (meta.state === 'initializing' && count === 1)
      return /** @type {import('./type').VaultInitializingMetadata} */ (meta);
    if (
      meta.state !== 'ready' ||
      typeof meta.fingerprint !== 'string' ||
      typeof meta.writes !== 'number' ||
      !Number.isSafeInteger(meta.writes) ||
      meta.writes < 0 ||
      meta.writes < count - 1 ||
      meta.writes > writeLimit
    )
      throw Error('Invalid vault metadata');
    return /** @type {import('./type').VaultReadyMetadata} */ (meta);
  }

  /** @param {import('./type').VaultSession} session */
  const fingerprint = (session) => session.index('vault-meta', 'identity');
  /**
   * @param {IDBDatabase} db
   * @param {import('./type').VaultMetadata | null} [meta]
   */
  async function ready(db, meta) {
    const header = meta || (await state(db));
    if (header?.state !== 'ready') throw Error('Vault is not initialized');
    const session = await keyRepository.load();
    if ((await fingerprint(session)) !== header.fingerprint) throw Error('Vault identity mismatch');
    return { header, session };
  }
  /**
   * @param {import('./type').VaultSession} session
   * @param {string} namespace
   * @param {string} id
   */
  const recordKey = async (session, namespace, id) =>
    'record:' + (await session.index(namespace, id));

  return Object.freeze({
    // Only the trusted migration coordinator may authorize creation after proving no older
    // ciphertext exists outside this store. Normal reads and writes never generate keys.
    initialize({ allowCreate = false } = {}) {
      return exclusive(async (db) => {
        const meta = await state(db);
        if (meta?.state === 'ready') {
          await ready(db, meta);
          await checkConsent();
          return;
        }
        if (allowCreate !== true) throw Error('Vault is not initialized');
        if (!meta) {
          if ((await keyRepository.status()) !== 'empty') throw Error('Vault data metadata lost');
          await checkConsent();
          await put(db, 'meta', { version, state: 'initializing' });
        }
        await checkConsent();
        const session = await keyRepository.load({ allowCreate: true });
        const identity = await fingerprint(session);
        await checkConsent();
        await put(db, 'meta', { version, state: 'ready', fingerprint: identity, writes: 0 });
      });
    },
    get(namespace, id) {
      return exclusive(async (db) => {
        const { session } = await ready(db);
        const key = await recordKey(session, namespace, id);
        const record = await read(db, key);
        const value = record === undefined ? undefined : await session.open(namespace, id, record);
        await checkConsent();
        return value;
      });
    },
    set(namespace, id, value) {
      return exclusive(async (db) => {
        const { header, session } = await ready(db);
        const key = await recordKey(session, namespace, id);
        if (header.writes >= writeLimit) throw Error('Vault encryption budget exhausted');
        await checkConsent();
        // Reserve before encrypting, including failed attempts. Never recycle the budget.
        await put(db, 'meta', { ...header, writes: header.writes + 1 });
        const record = await session.seal(namespace, id, value);
        await checkConsent();
        await put(db, key, record);
      });
    },
    // Atomic multi-record CAS. Crypto runs outside the IDB transaction; the shared
    // vault Web Lock spans comparison, encryption budget reservation and durable commit.
    batch(changes, { beforeCommit, minimumWrites = 0 } = {}) {
      return exclusive(async (db) => {
        if (
          (beforeCommit !== undefined && typeof beforeCommit !== 'function') ||
          !Number.isSafeInteger(minimumWrites) ||
          minimumWrites < 0 ||
          minimumWrites > writeLimit
        )
          throw Error('Invalid vault batch options');
        if (!Array.isArray(changes) || !changes.length || changes.length > 4096)
          throw Error('Invalid vault batch size');
        const { header, session } = await ready(db);
        /** @type {(import('./type').VaultBatchChange & {key: string})[]} */
        const entries = [];
        const seen = new Set();
        for (const change of changes) {
          if (
            !change ||
            !Object.hasOwn(change, 'expected') ||
            (change.remove === true
              ? Object.hasOwn(change, 'value')
              : change.remove !== undefined || change.value === undefined)
          )
            throw Error('Invalid vault batch change');
          const key = await recordKey(session, change.namespace, change.id);
          if (seen.has(key)) throw Error('Duplicate vault batch record');
          seen.add(key);
          entries.push({ ...change, key });
        }
        const previous = await transaction(db, 'readonly', (store) => {
          const requests = entries.map((entry) => store.get(entry.key));
          return () => requests.map((request) => /** @type {unknown} */ (request.result));
        });
        for (const [index, entry] of entries.entries()) {
          const ciphertext = previous[index];
          const value =
            ciphertext === undefined
              ? undefined
              : await session.open(entry.namespace, entry.id, ciphertext);
          if (JSON.stringify(value) !== JSON.stringify(entry.expected))
            throw Error('Vault batch revision conflict');
        }
        const writes = entries.filter((entry) => entry.remove !== true).length;
        if (header.writes + Math.max(writes, minimumWrites) > writeLimit)
          throw Error('Vault encryption budget exhausted');
        await checkConsent();
        if (writes) await put(db, 'meta', { ...header, writes: header.writes + writes });
        /** @type {{key: string, remove: boolean, record: import('./type').VaultCiphertext | undefined}[]} */
        const prepared = [];
        for (const entry of entries) {
          await checkConsent();
          prepared.push({
            key: entry.key,
            remove: entry.remove === true,
            record:
              entry.remove === true
                ? undefined
                : await session.seal(entry.namespace, entry.id, entry.value),
          });
        }
        await checkConsent();
        // Internal cross-store migration hook only; must not reenter the Vault lock.
        // CAS, budget reservation and encryption have succeeded before source deletion.
        // A subsequent failure is reconciled using the durable source receipt.
        if (beforeCommit) await beforeCommit();
        await checkConsent();
        await transaction(db, 'readwrite', (store) => {
          for (const entry of prepared) {
            if (entry.remove) store.delete(entry.key);
            else store.put(entry.record, entry.key);
          }
          return () => undefined;
        });
        await checkConsent();
      });
    },
    remove(namespace, id) {
      return exclusive(async (db) => {
        const { session } = await ready(db);
        const key = await recordKey(session, namespace, id);
        await checkConsent();
        await transaction(db, 'readwrite', (store) => {
          store.delete(key);
          return () => undefined;
        });
      });
    },
  });
}
