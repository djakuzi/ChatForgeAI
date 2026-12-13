'use strict';

// One encrypted record for the four bounded collections; manager serialization owns read/modify/write.
// No tab messaging while this repository holds its lock.
/**
 * @param {import('./manager-storage.type').ManagerStorageOptions} options
 * @returns {import('./manager-storage.type').ManagerStorage}
 */
function createManagerStorage({ admission, lifecycle, legacy, vault, lockApi }) {
  /** @type {(keyof import('./manager-storage.type').ManagerStoredData)[]} */
  const keys = ['managerConfig', 'chatProfiles', 'savedProfiles', 'chatHistory'];
  const marker = 'managerVaultState';
  const signal = 'managerDataRevision';
  /**
   * @param {unknown} a
   * @param {unknown} b
   */
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /**
   * @param {unknown} value
   * @returns {value is Record<string, unknown>}
   */
  const object = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  /**
   * @param {unknown} data
   * @returns {import('./manager-storage.type').ManagerStoredData}
   */
  function normalize(data) {
    if (!object(data)) throw Error('Invalid manager data');
    const value = {
      managerConfig: data.managerConfig === undefined ? {} : data.managerConfig,
      chatProfiles: data.chatProfiles === undefined ? {} : data.chatProfiles,
      savedProfiles: data.savedProfiles === undefined ? {} : data.savedProfiles,
      chatHistory: data.chatHistory === undefined ? [] : data.chatHistory,
    };
    if (
      !object(value.managerConfig) ||
      !object(value.chatProfiles) ||
      !object(value.savedProfiles) ||
      !Array.isArray(value.chatHistory) ||
      Object.keys(value.chatProfiles).length > 200 ||
      Object.keys(value.savedProfiles).length > 30 ||
      value.chatHistory.length > 50
    )
      throw Error('Invalid manager data');
    // Collection bounds and envelope are validated; nested legacy data is unchanged.
    return /** @type {import('./manager-storage.type').ManagerStoredData} */ (value);
  }
  /** @param {number} revision */
  async function check(revision) {
    if (!(await admission.authorize(revision))) throw Error('Manager access not authorized');
  }
  async function source() {
    return legacy.get([
      ...keys,
      marker,
      signal,
      'settingsVaultState',
      'smartJournalVaultState',
      'orchestratorVaultState',
    ]);
  }
  /**
   * @param {import('./manager-storage.type').ManagerStorageVault} storage
   * @returns {Promise<import('./manager-storage.type').ManagerStorageRecord>}
   */
  async function protectedRecord(storage) {
    const record = await storage.get('manager', 'persistent');
    if (
      !object(record) ||
      record.version !== 1 ||
      typeof record.revision !== 'number' ||
      !Number.isSafeInteger(record.revision) ||
      record.revision < 0 ||
      !same(record.data, normalize(record.data))
    )
      throw Error('Protected manager data missing or invalid');
    // Preserve the original protected record for exact migration equality checks.
    return /** @type {import('./manager-storage.type').ManagerStorageRecord} */ (record);
  }
  /**
   * @param {import('./manager-storage.type').ManagerStorageVault} storage
   * @param {number} revision
   */
  async function migrate(storage, revision) {
    let old = await source();
    if (old[marker] !== undefined && old[marker] !== 'committing' && old[marker] !== 'ready')
      throw Error('Unknown manager migration state');
    if (old[marker] === undefined) {
      if (old[signal] !== undefined) throw Error('Manager migration marker missing');
      await storage.initialize({
        allowCreate:
          old.settingsVaultState === undefined &&
          old.smartJournalVaultState === undefined &&
          old.orchestratorVaultState === undefined,
      });
      const stage = { version: 1, revision: 0, data: normalize(old) };
      const existing = await storage.get('manager', 'persistent');
      if (existing === undefined) await storage.set('manager', 'persistent', stage);
      else if (!same(existing, stage)) throw Error('Manager migration source changed');
      if (!same(await protectedRecord(storage), stage))
        throw Error('Manager migration verification failed');
      old = await source();
      if (old[marker] !== undefined || !same(normalize(old), stage.data))
        throw Error('Manager migration source changed');
      await check(revision);
      await legacy.set({ [marker]: 'committing' });
    }
    const record = await protectedRecord(storage);
    old = await source();
    if (old[marker] === 'committing') {
      if (
        record.revision !== 0 ||
        keys.some((key) => old[key] !== undefined && !same(old[key], record.data[key]))
      )
        throw Error('Manager migration source changed');
      await check(revision);
      await legacy.remove(keys);
      old = await source();
      if (old[marker] !== 'committing' || keys.some((key) => old[key] !== undefined))
        throw Error('Manager migration cleanup failed');
      await check(revision);
      await legacy.set({ [marker]: 'ready' });
    } else if (old[marker] !== 'ready' || keys.some((key) => old[key] !== undefined)) {
      throw Error('Manager migration not ready');
    }
    return record;
  }

  /**
   * @param {number | null} revision
   * @param {import('../type').ManagerDataPatch} [patch]
   */
  async function run(revision, patch) {
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)
      throw Error('Invalid consent revision');
    return lockApi.request('auto-continue-manager-storage', async () => {
      await check(revision);
      if (patch && Object.keys(patch).some((key) => !keys.some((field) => field === key)))
        throw Error('Unknown manager field');
      if (revision === 0) {
        const old = await source();
        if (old[marker] !== undefined || old[signal] !== undefined)
          throw Error('Protected manager data cannot use preview');
        const data = normalize({ ...old, ...patch });
        if (patch) {
          await check(revision);
          await legacy.set(patch);
        }
        await check(revision);
        return data;
      }
      const authorize = () => lifecycle.authorize(revision);
      if (!(await authorize())) throw Error('Manager access not authorized');
      const storage = vault(authorize);
      let record = await migrate(storage, revision);
      if (patch) {
        if (record.revision >= Number.MAX_SAFE_INTEGER) throw Error('Manager revision exhausted');
        record = {
          version: 1,
          revision: record.revision + 1,
          data: normalize({ ...record.data, ...patch }),
        };
        await check(revision);
        await storage.set('manager', 'persistent', record);
        await check(revision);
        await legacy.set({ [signal]: record.revision });
      }
      await check(revision);
      return record.data;
    });
  }

  return Object.freeze({
    async get(revision) {
      return run(revision === undefined ? await admission.capture() : revision);
    },
    async set(patch, revision) {
      return run(revision === undefined ? await admission.capture() : revision, patch);
    },
  });
}

/**
 * @param {import('./manager-storage.type').ManagerStorageRuntime} runtime
 * @param {import('./manager-storage.type').ManagerStorage} storage
 */
function registerManagerStorageMessages(runtime, storage) {
  const pages = ['popup.html', 'dashboard.html'].map((name) => runtime.getURL(name));
  runtime.onMessage.addListener((raw, sender, respond) => {
    const message =
      raw && typeof raw === 'object' ? /** @type {Record<string, unknown>} */ (raw) : null;
    if (message?.type !== 'MANAGER_DATA') return;
    const url = (sender.url || '').split('#')[0];
    if (
      sender.id !== runtime.id ||
      !pages.includes(url) ||
      (sender.frameId !== undefined && sender.frameId !== 0) ||
      (sender.documentLifecycle && sender.documentLifecycle !== 'active')
    )
      return;
    if (
      message.action !== 'get' ||
      typeof message.privacyRevision !== 'number' ||
      !Number.isSafeInteger(message.privacyRevision) ||
      message.privacyRevision < 0
    ) {
      respond({ ok: false });
      return;
    }
    storage.get(message.privacyRevision).then(
      (data) =>
        respond({
          ok: true,
          data:
            url === runtime.getURL('popup.html')
              ? { chatProfiles: data.chatProfiles, savedProfiles: data.savedProfiles }
              : { chatHistory: data.chatHistory },
        }),
      () => respond({ ok: false }),
    );
    return true;
  });
}
