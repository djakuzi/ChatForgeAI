'use strict';

// Worker-only journal repository. The caller must serialize effects with the existing lease queue.
// Do not activate until all legacy readers/writers and consent-denied cleanup are cut over.
/**
 * @param {import('./smart-journal-storage.type').SmartJournalStorageOptions} options
 * @returns {import('./smart-journal-storage.type').SmartJournalStorage}
 */
function createSmartJournalStorage({ admission, lifecycle, legacy, vault, lockApi }) {
  const marker = 'smartJournalVaultState';
  const signal = 'smartJournalRevision';
  const key = 'smartAttempts';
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
   * @returns {import('./smart-journal-storage.type').SmartJournalData}
   */
  function validate(data) {
    if (!object(data) || Object.keys(data).length > 200) throw Error('Invalid smart journal');
    for (const [route, record] of Object.entries(data)) {
      if (
        !route.startsWith('chat:') ||
        route.length > 500 ||
        !object(record) ||
        (record.state !== 'reserved' &&
          record.state !== 'confirmed' &&
          record.state !== 'reviewed') ||
        typeof record.attemptId !== 'string' ||
        !record.attemptId ||
        record.attemptId.length > 100 ||
        typeof record.turnKey !== 'string' ||
        !record.turnKey ||
        record.turnKey.length > 500 ||
        typeof record.at !== 'number' ||
        !Number.isSafeInteger(record.at) ||
        record.at < 0 ||
        (record.checkpoint !== undefined && record.state !== 'confirmed')
      )
        throw Error('Invalid smart journal entry');
    }
    // Checkpoint payloads remain unknown until the worker validates them.
    return /** @type {import('./smart-journal-storage.type').SmartJournalData} */ (data);
  }

  /** @param {number} revision */
  async function check(revision) {
    if (!(await admission.authorize(revision))) throw Error('Journal access not authorized');
  }

  const source = () =>
    legacy.get([
      key,
      marker,
      signal,
      'settingsVaultState',
      'managerVaultState',
      'orchestratorVaultState',
    ]);
  /** @param {Record<string, unknown>} old */
  const dataFrom = (old) => validate(old[key] === undefined ? {} : old[key]);

  /**
   * @param {import('./smart-journal-storage.type').SmartJournalVault} storage
   * @returns {Promise<import('./smart-journal-storage.type').SmartJournalRecord>}
   */
  async function read(storage) {
    const record = await storage.get('smart-journal', 'attempts');
    if (
      !object(record) ||
      record.version !== 1 ||
      typeof record.revision !== 'number' ||
      !Number.isSafeInteger(record.revision) ||
      record.revision < 0 ||
      !object(record.data)
    )
      throw Error('Protected journal missing or invalid');
    validate(record.data);
    // Preserve the original protected envelope for migration equality checks.
    return /** @type {import('./smart-journal-storage.type').SmartJournalRecord} */ (record);
  }

  /**
   * @param {import('./smart-journal-storage.type').SmartJournalVault} storage
   * @param {number} revision
   */
  async function migrate(storage, revision) {
    let old = await source();
    if (old[marker] !== undefined && old[marker] !== 'committing' && old[marker] !== 'ready')
      throw Error('Unknown journal migration state');
    if (old[marker] === undefined) {
      if (old[signal] !== undefined) throw Error('Journal migration marker missing');
      await storage.initialize({
        allowCreate:
          old.settingsVaultState === undefined &&
          old.managerVaultState === undefined &&
          old.orchestratorVaultState === undefined,
      });
      const stage = { version: 1, revision: 0, data: dataFrom(old) };
      const existing = await storage.get('smart-journal', 'attempts');
      if (existing === undefined) await storage.set('smart-journal', 'attempts', stage);
      else if (!same(existing, stage)) throw Error('Journal migration source changed');
      if (!same(await read(storage), stage)) throw Error('Journal migration verification failed');
      old = await source();
      if (old[marker] !== undefined || !same(dataFrom(old), stage.data))
        throw Error('Journal migration source changed');
      await check(revision);
      await legacy.set({ [marker]: 'committing' });
    }
    const record = await read(storage);
    old = await source();
    if (old[marker] === 'committing') {
      if (record.revision !== 0 || (old[key] !== undefined && !same(dataFrom(old), record.data)))
        throw Error('Journal migration source changed');
      await check(revision);
      await legacy.remove([key]);
      old = await source();
      if (old[marker] !== 'committing' || old[key] !== undefined)
        throw Error('Journal migration cleanup failed');
      await check(revision);
      await legacy.set({ [marker]: 'ready' });
    } else if (old[marker] !== 'ready' || old[key] !== undefined) {
      throw Error('Journal migration not ready');
    }
    return record;
  }

  /**
   * @param {number} revision
   * @param {{expectedRevision: number, data: import('./smart-journal-storage.type').SmartJournalData}} [update]
   */
  async function run(revision, update) {
    if (!Number.isSafeInteger(revision) || revision <= 0) throw Error('Invalid consent revision');
    return lockApi.request('auto-continue-smart-journal', async () => {
      await check(revision);
      const authorize = () => lifecycle.authorize(revision);
      if (!(await authorize())) throw Error('Journal access not authorized');
      const storage = vault(authorize);
      let record = await migrate(storage, revision);
      if (update) {
        if (record.revision !== update.expectedRevision) throw Error('Journal revision conflict');
        if (record.revision >= Number.MAX_SAFE_INTEGER) throw Error('Journal revision exhausted');
        record = {
          version: 1,
          revision: record.revision + 1,
          data: validate(update.data),
        };
        await check(revision);
        await storage.set('smart-journal', 'attempts', record);
        await check(revision);
        await legacy.set({ [signal]: record.revision });
      }
      await check(revision);
      return record;
    });
  }

  return Object.freeze({
    get(revision) {
      return run(revision);
    },
    set(revision, expectedRevision, data) {
      return run(revision, { expectedRevision, data });
    },
  });
}
