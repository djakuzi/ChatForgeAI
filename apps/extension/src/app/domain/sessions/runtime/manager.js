'use strict';

// Independent serialization: never hold the lease mutex while messaging a controller.
(() => {
  // Native worker ports and bootstrap globals are the composition boundary.
  const platform = /** @type {import('./manager.type').ManagerPlatform} */ (
    /** @type {unknown} */ (chrome)
  );
  const host = /** @type {typeof globalThis & import('./manager.type').ManagerHost} */ (globalThis);
  const serial = ToolLocking.createSerialExecutor();
  const repository = createSessionStateRepository(ToolStorage.createSessionRecord('manager'));
  const messaging = ToolMessaging.create(platform);
  const tabTool = ToolTabs.create(platform);
  const permissionTool = ToolPermissions.create(platform);
  const alarmTool = ToolAlarms.create(platform);
  /** @type {import('./queue-scheduler.type').QueueScheduler} */
  const scheduler = createManagerQueueScheduler({
    alarmTool,
    getConfig: async () => managerConfig((await host.managerStorage.get()).managerConfig),
    isStopping: () => lifecycle.isStopping(),
    authorize: () => host.privacyAdmission.authorize(),
    onDue: () => serial(execution.pump).catch(() => {}),
  });
  const chatRuntime = createChatRuntimeService({
    tabTool,
    messaging,
    inject: (id) => injectChatContent(platform, id),
  });
  const profiles = createProfileService({
    target: chatRuntime.requireRoute,
    preferences,
    persist: (changes) => host.managerStorage.set(changes),
  });
  const sessions = createSessionService({
    repository,
    preferences,
    persist: (changes) => host.managerStorage.set(changes),
    profiles,
    admission: { capture: () => host.privacyAdmission.capture() },
    tabTool,
    scheduler,
    isStopping: () => lifecycle.isStopping(),
  });
  /** @type {import('./queue-execution.type').QueueExecution} */
  const execution = createQueueExecutionService({
    repository,
    preferences,
    profiles,
    sessions,
    scheduler,
    chatRuntime,
    permissionTool,
    admission: {
      capture: () => host.privacyAdmission.capture(),
      authorize: (revision) => host.privacyAdmission.authorize(revision),
    },
    isStopping: () => lifecycle.isStopping(),
  });
  const commands = createManagerCommands({
    repository,
    preferences,
    readData: () => host.managerStorage.get(),
    persist: (changes) => host.managerStorage.set(changes),
    admission: {
      capture: () => host.privacyAdmission.capture(),
      authorize: (revision) => host.privacyAdmission.authorize(revision),
    },
    isStopping: () => lifecycle.isStopping(),
    profiles,
    sessions,
    execution,
    scheduler,
    chatRuntime,
    tabTool,
    permissionTool,
  });
  /** @type {import('./lifecycle.type').ManagerLifecycle} */
  const lifecycle = createManagerLifecycle({
    repository,
    serial,
    admission: { authorize: () => host.privacyAdmission.authorize() },
    sessions,
    scheduler,
    chatRuntime,
  });
  /** @returns {Promise<import('../type').ManagerPreferences>} */
  async function preferences() {
    const data = await host.managerStorage.get();
    const { settings } = await host.globalSettingsAccess.get();
    return {
      config: managerConfig(data.managerConfig),
      settings,
      profiles: data.chatProfiles || {},
      presets: data.savedProfiles || {},
      history: data.chatHistory || [],
    };
  }
  host.drainPrivacyManager = lifecycle.drain;
  host.resetPrivacyManager = lifecycle.reset;
  platform.runtime.onMessage.addListener((raw, sender, respond) => {
    const message =
      raw && typeof raw === 'object' ? /** @type {Record<string, unknown>} */ (raw) : null;
    const tabId = sender.tab?.id;
    if (
      message?.type === 'SESSION_REPORT' &&
      typeof tabId === 'number' &&
      tabId &&
      sender.frameId === 0
    ) {
      serial(async () => {
        await sessions.report(
          { privacyRevision: message.privacyRevision, snapshot: message.snapshot },
          { tab: { id: tabId }, documentLifecycle: sender.documentLifecycle },
        );
      }).then(
        () => respond({ ok: true }),
        () => respond({ ok: false }),
      );
      return true;
    }
    if (message?.type !== 'MANAGER' || !sender.url?.startsWith(platform.runtime.getURL('')))
      return;
    // Sender/admission checks and operation-specific validation remain in place.
    // The candidate assertion is not a full validator of the incoming RPC.
    const candidate = /** @type {import('../api/manager-commands.type').ManagerCommand} */ (
      /** @type {unknown} */ (message)
    );
    serial(() => commands.execute(candidate)).then(respond, (error) => {
      const failure = /** @type {{message?: unknown} | null | undefined} */ (error);
      respond({ error: String(failure?.message || error) });
    });
    return true;
  });
  tabTool.onRemoved(lifecycle.remove);
  tabTool.onUpdated(lifecycle.onUpdated);
  permissionTool.onRemoved(lifecycle.onPermissionRemoved);
  alarmTool.onAlarm(scheduler.onAlarm);
})();
