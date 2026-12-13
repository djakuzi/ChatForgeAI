import type {
  SecureStorage,
  VaultBatchChange,
  VaultCiphertext,
  VaultInitializingMetadata,
  VaultKeyRepository,
  VaultLockApi,
  VaultMetadata,
  VaultReadyMetadata,
  VaultSession,
} from './type';

// Trusted-context API only. Consent changes and future migrations must use the same lock.
export function createSecureStorage(
  keyRepository: VaultKeyRepository,
  authorize: () => boolean | Promise<boolean>,
  databaseApi: IDBFactory = indexedDB,
  lockApi: VaultLockApi = navigator.locks,
): SecureStorage {
  const database = 'auto-continue-vault-data';
  const storeName = 'vault';
  const version = 1;
  const writeLimit = 1000000;

  function openDatabase(): Promise<IDBDatabase> {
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

  function transaction<T>(
    db: IDBDatabase,
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => () => T,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode, { durability: 'strict' });
      let result: (() => T) | undefined;
      let failure: unknown;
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

  const read = (db: IDBDatabase, key: string): Promise<unknown> =>
    transaction(db, 'readonly', (store) => {
      const request = store.get(key);
      return () => request.result;
    });
  const put = (db: IDBDatabase, key: string, value: unknown) =>
    transaction(db, 'readwrite', (store) => {
      store.put(value, key);
      return () => undefined;
    });

  async function checkConsent() {
    if ((await authorize()) !== true) throw Error('Vault access not authorized');
  }

  async function exclusive<T>(action: (db: IDBDatabase) => Promise<T>): Promise<T> {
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

  async function state(db: IDBDatabase): Promise<VaultMetadata | null> {
    const { meta: input, count } = await transaction(db, 'readonly', (store) => {
      const header = store.get('meta');
      const size = store.count();
      return () => ({ meta: header.result as unknown, count: size.result });
    });
    if (input === undefined && count === 0) return null;
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw Error('Vault metadata missing or incompatible');
    const meta = input as Record<string, unknown>;
    if (meta.version !== version) throw Error('Vault metadata missing or incompatible');
    if (meta.state === 'initializing' && count === 1) return meta as VaultInitializingMetadata;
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
    return meta as VaultReadyMetadata;
  }

  const fingerprint = (session: VaultSession) => session.index('vault-meta', 'identity');
  async function ready(db: IDBDatabase, meta?: VaultMetadata | null) {
    const header = meta || (await state(db));
    if (header?.state !== 'ready') throw Error('Vault is not initialized');
    const session = await keyRepository.load();
    if ((await fingerprint(session)) !== header.fingerprint) throw Error('Vault identity mismatch');
    return { header, session };
  }
  const recordKey = async (session: VaultSession, namespace: string, id: string) =>
    'record:' + (await session.index(namespace, id));

  return Object.freeze<SecureStorage>({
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
        const entries: (VaultBatchChange & { key: string })[] = [];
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
          return () => requests.map((request) => request.result as unknown);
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
        const prepared: { key: string; remove: boolean; record: VaultCiphertext | undefined }[] =
          [];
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
