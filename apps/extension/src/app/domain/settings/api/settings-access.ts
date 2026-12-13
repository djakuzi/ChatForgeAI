import type { AutomationSettings } from '../../automation/runtime/type';
import { DEFAULTS, validateSettings } from '../settings';
import type {
  SettingsAccess,
  SettingsAccessOptions,
  SettingsOperation,
  SettingsRuntime,
  SettingsValue,
} from '../type';

// Only the worker instantiates this service. Revision zero is an unpublished legacy preview,
// never an authorization to initialize the vault. No fallback from a protected record.
export function createSettingsAccess({
  admission,
  lifecycle,
  legacy,
  protectedRepository,
  lockApi,
}: SettingsAccessOptions): SettingsAccess {
  const signal = 'settingsChangeRevision';

  async function check(revision: number) {
    if (!(await admission.authorize(revision))) throw Error('Settings access not authorized');
  }

  async function preview(revision: number, operation: SettingsOperation): Promise<SettingsValue> {
    return lockApi.request('auto-continue-settings-migration', async () => {
      await check(revision);
      const stored = await legacy.get(['settings', 'settingsVaultState', signal]);
      if (stored.settingsVaultState !== undefined)
        throw Error('Protected settings cannot use preview');
      const current = stored[signal] ?? 0;
      if (typeof current !== 'number' || !Number.isSafeInteger(current) || current < 0)
        throw Error('Invalid settings revision');
      if (operation.action === 'get') {
        await check(revision);
        // Preserve the unpublished preview's existing legacy merge.
        const settings = stored.settings as Partial<AutomationSettings>;
        return { settings: { ...DEFAULTS, ...settings }, revision: current };
      }
      const { settings, expectedRevision } = operation;
      if (current !== expectedRevision || current >= Number.MAX_SAFE_INTEGER)
        throw Error('Settings revision conflict');
      await check(revision);
      await legacy.set({ settings, [signal]: current + 1 });
      await check(revision);
      return { settings, revision: current + 1 };
    });
  }

  async function execute(
    revision: number | null,
    action: 'get' | 'set',
    settings?: unknown,
    expectedRevision?: unknown,
  ): Promise<SettingsValue> {
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)
      throw Error('Invalid consent revision');
    await check(revision);
    let operation: SettingsOperation = { action: 'get' };
    if (action === 'set') {
      if (!settings || typeof settings !== 'object' || Array.isArray(settings))
        throw Error('Invalid settings');
      if (
        Object.keys(settings).some((key) => !Object.hasOwn(DEFAULTS, key)) ||
        Object.keys(DEFAULTS).some((key) => !Object.hasOwn(settings, key)) ||
        validateSettings(settings)
      )
        throw Error('Invalid settings');
      if (
        typeof expectedRevision !== 'number' ||
        !Number.isSafeInteger(expectedRevision) ||
        expectedRevision < 0
      )
        throw Error('Invalid settings revision');
      operation = {
        action: 'set',
        settings: settings as AutomationSettings,
        expectedRevision,
      };
    }
    if (revision === 0) return preview(revision, operation);

    const authorize = () => lifecycle.authorize(revision);
    if (!(await authorize())) throw Error('Settings access not authorized');
    const { repository, storage } = protectedRepository(authorize);
    const marker = (await legacy.get('settingsVaultState')).settingsVaultState;
    if (marker === undefined) {
      if (action !== 'get') throw Error('Settings migration not ready');
      const { managerVaultState, smartJournalVaultState, orchestratorVaultState } =
        await legacy.get(['managerVaultState', 'smartJournalVaultState', 'orchestratorVaultState']);
      await storage.initialize({
        allowCreate:
          managerVaultState === undefined &&
          smartJournalVaultState === undefined &&
          orchestratorVaultState === undefined,
      });
    }
    const result =
      operation.action === 'get'
        ? await repository.migrate()
        : await repository.set(operation.settings, operation.expectedRevision);
    await check(revision);
    if (action === 'set') {
      // Non-content notification only. A failed signal must never restore legacy plaintext.
      await legacy.set({ [signal]: 'vault:' + result.revision });
    }
    await check(revision);
    return result;
  }

  return Object.freeze({
    async get(revision?: number | null) {
      const captured = revision === undefined ? await admission.capture() : revision;
      return lockApi.request('auto-continue-settings-access', () => execute(captured, 'get'));
    },
    set(revision: number, settings: unknown, expectedRevision: unknown) {
      return lockApi.request('auto-continue-settings-access', () =>
        execute(revision, 'set', settings, expectedRevision),
      );
    },
  });
}

export function registerSettingsMessages(runtime: SettingsRuntime, access: SettingsAccess) {
  const pages = ['popup.html', 'options.html', 'orchestrator.html'].map((name) =>
    runtime.getURL(name),
  );
  runtime.onMessage.addListener((raw, sender, respond) => {
    const message =
      raw && typeof raw === 'object' && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : null;
    if (message?.type !== 'GLOBAL_SETTINGS') return;
    const page = (sender.url || '').split('#')[0];
    if (
      sender.id !== runtime.id ||
      !pages.includes(page) ||
      (sender.frameId !== undefined && sender.frameId !== 0) ||
      (sender.documentLifecycle && sender.documentLifecycle !== 'active')
    )
      return;
    Promise.resolve()
      .then(async () => {
        const revision = message.privacyRevision;
        if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)
          throw Error('Invalid consent revision');
        if (message.action === 'get') return access.get(revision);
        if (message.action === 'set' && page === runtime.getURL('options.html'))
          return access.set(revision, message.settings, message.expectedRevision);
        throw Error('Unknown settings action');
      })
      .then(
        (value) => respond({ ok: true, ...value }),
        () => respond({ ok: false }),
      );
    return true;
  });
}
