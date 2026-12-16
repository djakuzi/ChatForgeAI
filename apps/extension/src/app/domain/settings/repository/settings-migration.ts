import type { AutomationSettings } from '../../automation/runtime/type';
import type {
  ProtectedSettingsRecord,
  SettingsRepository,
  SettingsRepositoryOptions,
} from '../type';

// Trusted repository. Before migration, all legacy settings writers must be quiesced.
// Consent changes/reset must use this lock before the Secure Storage lock.
export function createGlobalSettingsRepository({
  storage,
  legacy,
  defaults,
  validate,
  authorize,
  lockApi = navigator.locks,
}: SettingsRepositoryOptions): SettingsRepository {
  const namespace = 'settings';
  const id = 'global';
  const version = 1;
  const marker = 'settingsVaultState';
  const committing = 'v1:committing';
  const ready = 'v1:ready';
  const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

  function normalize(value: unknown): AutomationSettings {
    if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value)))
      throw Error('Invalid settings');
    const source = (value || {}) as Record<string, unknown>;
    if (Object.keys(source).some((key) => !Object.hasOwn(defaults, key)))
      throw Error('Unknown settings field');
    const keys = Object.keys(defaults) as (keyof typeof defaults)[];
    const settings = Object.fromEntries(
      keys.map((key) => [key, Object.hasOwn(source, key) ? source[key] : defaults[key]]),
    );
    if (validate(settings)) throw Error('Invalid settings');
    // The existing validator and key projection establish the repository contract.
    return settings as AutomationSettings;
  }
  function snapshot(value: unknown): ProtectedSettingsRecord {
    return { version, sourcePresent: value !== undefined, revision: 0, settings: normalize(value) };
  }
  function verify(input: unknown): ProtectedSettingsRecord {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw Error('Invalid protected settings');
    const record = input as Record<string, unknown>;
    if (
      record.version !== version ||
      typeof record.sourcePresent !== 'boolean' ||
      typeof record.revision !== 'number' ||
      !Number.isSafeInteger(record.revision) ||
      record.revision < 0 ||
      !record.settings
    )
      throw Error('Invalid protected settings');
    // Older protected records gain newly introduced defaults without discarding preferences.
    return { ...record, settings: normalize(record.settings) } as ProtectedSettingsRecord;
  }
  async function checkConsent() {
    if ((await authorize()) !== true) throw Error('Settings access not authorized');
  }
  function exclusive<T>(action: () => Promise<T>) {
    return lockApi.request('auto-continue-settings-migration', async () => {
      await checkConsent();
      return action();
    });
  }
  async function source() {
    await checkConsent();
    const state = await legacy.get(['settings', marker]);
    if (state[marker] !== undefined && state[marker] !== committing && state[marker] !== ready)
      throw Error('Unknown settings migration state');
    return state;
  }
  async function protectedRecord() {
    const record = await storage.get(namespace, id);
    if (record === undefined) throw Error('Protected settings missing');
    return verify(record);
  }
  async function current() {
    const state = await source();
    if (state[marker] !== ready || state.settings !== undefined)
      throw Error('Settings migration not ready');
    return protectedRecord();
  }
  function publicValue(record: ProtectedSettingsRecord) {
    return { revision: record.revision, settings: record.settings };
  }

  return Object.freeze({
    migrate() {
      return exclusive(async () => {
        let state = await source();
        if (state[marker] === ready) {
          const record = await current();
          await checkConsent();
          return publicValue(record);
        }
        if (state[marker] === undefined) {
          const stage = snapshot(state.settings);
          const existing = await storage.get(namespace, id);
          if (existing === undefined) await storage.set(namespace, id, stage);
          else if (!same(verify(existing), stage))
            throw Error('Legacy settings changed after staging');
          if (!same(await protectedRecord(), stage))
            throw Error('Settings staging verification failed');
          state = await source();
          if (state[marker] !== undefined || !same(snapshot(state.settings), stage))
            throw Error('Legacy settings changed during staging');
          await checkConsent();
          await legacy.set({ [marker]: committing });
        }
        // A crash before or after removing the legacy copy can resume here.
        const record = await protectedRecord();
        state = await source();
        if (state[marker] !== committing || record.revision !== 0)
          throw Error('Invalid settings cutover state');
        if (state.settings !== undefined) {
          if (!same(snapshot(state.settings), record))
            throw Error('Legacy settings changed during cutover');
          await checkConsent();
          await legacy.remove('settings');
        }
        state = await source();
        if (state[marker] !== committing || state.settings !== undefined)
          throw Error('Legacy settings cleanup failed');
        await checkConsent();
        await legacy.set({ [marker]: ready });
        return publicValue(record);
      });
    },
    get() {
      return exclusive(async () => {
        const record = await current();
        await checkConsent();
        return publicValue(record);
      });
    },
    set(settings: Partial<AutomationSettings>, expectedRevision: number) {
      return exclusive(async () => {
        const previous = await current();
        if (previous.revision !== expectedRevision) throw Error('Settings revision conflict');
        if (previous.revision >= Number.MAX_SAFE_INTEGER)
          throw Error('Settings revision exhausted');
        if (settings === undefined) throw Error('Settings required');
        const record = {
          ...previous,
          revision: previous.revision + 1,
          settings: normalize(settings),
        };
        await checkConsent();
        await storage.set(namespace, id, record);
        return publicValue(record);
      });
    },
  });
}
