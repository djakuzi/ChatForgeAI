'use strict';

// Trusted-context API only. Consent changes and future migrations must use the same lock.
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

  function transaction(db, mode, action) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode, { durability: 'strict' });
      let result;
      let failure;
      tx.oncomplete = () => resolve(result?.());
      tx.onabort = () => reject(failure || tx.error || Error('Vault data transaction aborted'));
      try {
        result = action(tx.objectStore(storeName));
      } catch (error) {
        failure = error;
        tx.abort();
      }
    });
  }

  const read = (db, key) =>
    transaction(db, 'readonly', (store) => {
      const request = store.get(key);
      return () => request.result;
    });
  const put = (db, key, value) =>
    transaction(db, 'readwrite', (store) => {
      store.put(value, key);
    });

  async function checkConsent() {
    if ((await authorize()) !== true) throw Error('Vault access not authorized');
  }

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

  async function state(db) {
    const { meta, count } = await transaction(db, 'readonly', (store) => {
      const header = store.get('meta');
      const size = store.count();
      return () => ({ meta: header.result, count: size.result });
    });
    if (meta === undefined && count === 0) return null;
    if (meta?.version !== version) throw Error('Vault metadata missing or incompatible');
    if (meta.state === 'initializing' && count === 1) return meta;
    if (
      meta.state !== 'ready' ||
      typeof meta.fingerprint !== 'string' ||
      !Number.isSafeInteger(meta.writes) ||
      meta.writes < 0 ||
      meta.writes < count - 1 ||
      meta.writes > writeLimit
    )
      throw Error('Invalid vault metadata');
    return meta;
  }

  const fingerprint = (session) => session.index('vault-meta', 'identity');
  async function ready(db, meta) {
    const header = meta || (await state(db));
    if (header?.state !== 'ready') throw Error('Vault is not initialized');
    const session = await keyRepository.load();
    if ((await fingerprint(session)) !== header.fingerprint) throw Error('Vault identity mismatch');
    return { header, session };
  }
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
    remove(namespace, id) {
      return exclusive(async (db) => {
        const { session } = await ready(db);
        const key = await recordKey(session, namespace, id);
        await checkConsent();
        await transaction(db, 'readwrite', (store) => {
          store.delete(key);
        });
      });
    },
  });
}
