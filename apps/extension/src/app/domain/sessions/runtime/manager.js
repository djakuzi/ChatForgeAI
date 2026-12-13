'use strict';

// Independent serialization: never hold the lease mutex while messaging a controller.
(() => {
  const serial = ToolLocking.createSerialExecutor();
  const repository = createSessionStateRepository(ToolStorage.createSessionRecord('manager'));
  const { load, save } = repository;
  const messaging = ToolMessaging.create(chrome);
  const tabTool = ToolTabs.create(chrome);
  const permissionTool = ToolPermissions.create(chrome);
  const alarmTool = ToolAlarms.create(chrome);
  let privacyStopping = false;
  const scheduler = createManagerQueueScheduler({
    alarmTool,
    getConfig: async () => managerConfig((await globalThis.managerStorage.get()).managerConfig),
    isStopping: () => privacyStopping,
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
    isStopping: () => privacyStopping,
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
    isStopping: () => privacyStopping,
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
    isStopping: () => privacyStopping,
    profiles,
    sessions,
    execution,
    scheduler,
    chatRuntime,
    tabTool,
    permissionTool,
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
  // Drain the manager's own serialization before stopping controllers. Never hold the
  // lease mutex across tab messages. No automatic rearm after a privacy stop.
  globalThis.drainPrivacyManager = () => {
    privacyStopping = true;
    return serial(async () => {
      const state = await load();
      state.queue = [];
      state.nextAt = 0;
      await save(state);
      await scheduler.cancel();
      return Object.entries(state.sessions)
        .filter(([, session]) => activeMode(session.mode))
        .map(([id]) => Number(id));
    });
  };
  // No scheduling, profile deletion or history writes during denied-state cleanup.
  globalThis.resetPrivacyManager = () =>
    serial(async () => {
      if (!privacyStopping) return false;
      const state = await load();
      if (state.queue.length) return false;
      for (const [id, session] of Object.entries(state.sessions)) {
        if (!activeMode(session.mode)) continue;
        state.sessions[id] = summarizeManagerSession({
          ...session,
          mode: 'stopped',
          phase: 'Остановлено',
          stateCode: 'stopped',
          stopCode: 'user_stop',
          endedAt: Date.now(),
          nextActionAt: null,
          reason: 'Обработка данных остановлена. Новый запуск только вручную.',
        });
      }
      state.nextAt = 0;
      await save(state);
      privacyStopping = false;
      return true;
    });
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
  function remove(id) {
    serial(async () => {
      if (privacyStopping || !(await globalThis.privacyAdmission.authorize())) return;
      const state = await load();
      if (
        !state.sessions[id] &&
        !state.tempProfiles?.['tab:' + id] &&
        !state.queue.some((item) => item.id === id)
      )
        return;
      if (activeMode(state.sessions[id]?.mode)) {
        await sessions.record(state, id, {
          ...state.sessions[id],
          mode: 'stopped',
          stateCode: 'stopped',
          stopCode: 'page_closed',
          endedAt: Date.now(),
          nextActionAt: null,
          reason: 'Вкладка закрыта или перезагружена.',
        });
      }
      delete state.sessions[id];
      if (state.tempProfiles) delete state.tempProfiles['tab:' + id];
      state.queue = state.queue.filter((item) => item.id !== id);
      await save(state);
      await scheduler.arm(state);
    }).catch(() => {});
  }
  tabTool.onRemoved(remove);
  tabTool.onUpdated((id, change) => {
    if (change.status === 'loading' || change.discarded === true) remove(id);
    else if (change.url) {
      serial(async () => {
        if (privacyStopping || !(await globalThis.privacyAdmission.authorize())) return;
        const state = await load();
        const route = chatRoute(change.url);
        const next = state.queue.filter((item) => item.id !== id || item.route === route);
        const temporary = state.tempProfiles?.['tab:' + id];
        const migrating =
          activeMode(state.sessions[id]?.mode) &&
          temporary &&
          sessionKey(route, id).startsWith('chat:');
        if (temporary && temporary.route !== route && !migrating)
          delete state.tempProfiles['tab:' + id];
        else if (next.length === state.queue.length) return;
        state.queue = next;
        await save(state);
        await scheduler.arm(state);
      }).catch(() => {});
    }
  });
  permissionTool.onRemoved((permissions) => {
    if (!permissions.origins?.includes('https://chatgpt.com/*')) return;
    serial(async () => {
      if (privacyStopping) return;
      const state = await load();
      state.queue = [];
      for (const [id, session] of Object.entries(state.sessions)) {
        if (!activeMode(session.mode)) continue;
        try {
          await sessions.record(state, id, await chatRuntime.send(Number(id), 'STOP'));
        } catch {
          session.reason = 'Доступ отозван. Проверьте вкладку.';
        }
      }
      await save(state);
      await scheduler.arm(state);
    }).catch(() => {});
  });
  alarmTool.onAlarm(scheduler.onAlarm);
})();
