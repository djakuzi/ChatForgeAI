'use strict';

// Independent serialization: never hold the lease mutex while messaging a controller.
(() => {
  const serial = ToolLocking.createSerialExecutor();
  const repository = createSessionStateRepository(ToolStorage.createSessionRecord('manager'));
  const messaging = ToolMessaging.create(chrome);
  const tabTool = ToolTabs.create(chrome);
  const permissionTool = ToolPermissions.create(chrome);
  const alarmTool = ToolAlarms.create(chrome);
  const scheduler = createManagerQueueScheduler({
    alarmTool,
    getConfig: async () => managerConfig((await globalThis.managerStorage.get()).managerConfig),
    isStopping: () => lifecycle.isStopping(),
    authorize: () => globalThis.privacyAdmission.authorize(),
    onDue: () => serial(execution.pump).catch(() => {}),
  });
  const chatRuntime = createChatRuntimeService({
    tabTool,
    messaging,
    inject: (id) => injectChatContent(chrome, id),
  });
  const profiles = createProfileService({
    target: chatRuntime.requireRoute,
    preferences,
    persist: (changes) => globalThis.managerStorage.set(changes),
  });
  const sessions = createSessionService({
    repository,
    preferences,
    persist: (changes) => globalThis.managerStorage.set(changes),
    profiles,
    admission: { capture: () => globalThis.privacyAdmission.capture() },
    tabTool,
    scheduler,
    isStopping: () => lifecycle.isStopping(),
  });
  const execution = createQueueExecutionService({
    repository,
    preferences,
    profiles,
    sessions,
    scheduler,
    chatRuntime,
    permissionTool,
    admission: {
      capture: () => globalThis.privacyAdmission.capture(),
      authorize: (revision) => globalThis.privacyAdmission.authorize(revision),
    },
    isStopping: () => lifecycle.isStopping(),
  });
  const commands = createManagerCommands({
    repository,
    preferences,
    readData: () => globalThis.managerStorage.get(),
    persist: (changes) => globalThis.managerStorage.set(changes),
    admission: {
      capture: () => globalThis.privacyAdmission.capture(),
      authorize: (revision) => globalThis.privacyAdmission.authorize(revision),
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
  const lifecycle = createManagerLifecycle({
    repository,
    serial,
    admission: { authorize: () => globalThis.privacyAdmission.authorize() },
    sessions,
    scheduler,
    chatRuntime,
  });
  async function preferences() {
    const data = await globalThis.managerStorage.get();
    const { settings } = await globalThis.globalSettingsAccess.get();
    return {
      config: managerConfig(data.managerConfig),
      settings,
      profiles: data.chatProfiles || {},
      presets: data.savedProfiles || {},
      history: data.chatHistory || [],
    };
  }
  globalThis.drainPrivacyManager = lifecycle.drain;
  globalThis.resetPrivacyManager = lifecycle.reset;
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type === 'SESSION_REPORT' && sender.tab?.id && sender.frameId === 0) {
      serial(async () => {
        await sessions.report(message, sender);
      }).then(
        () => respond({ ok: true }),
        () => respond({ ok: false }),
      );
      return true;
    }
    if (message?.type !== 'MANAGER' || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
    serial(() => commands.execute(message)).then(respond, (error) =>
      respond({ error: error.message }),
    );
    return true;
  });
  tabTool.onRemoved(lifecycle.remove);
  tabTool.onUpdated(lifecycle.onUpdated);
  permissionTool.onRemoved(lifecycle.onPermissionRemoved);
  alarmTool.onAlarm(scheduler.onAlarm);
})();
