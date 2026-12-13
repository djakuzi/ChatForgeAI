'use strict';

// Independent serialization: never hold the lease mutex while messaging a controller.
(() => {
  const serial = ToolLocking.createSerialExecutor();
  const sessionStorage = ToolStorage.createSessionRecord('manager');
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
    onDue: () => serial(pump).catch(() => {}),
  });
  const profiles = createProfileService({
    target,
    preferences,
    persist: (changes) => globalThis.managerStorage.set(changes),
  });
  async function load() {
    return (
      (await sessionStorage.read()) || {
        sessions: {},
        queue: [],
        nextAt: 0,
        revision: 0,
        tempProfiles: {},
      }
    );
  }
  async function save(state) {
    state.revision = (state.revision || 0) + 1;
    await sessionStorage.write(state);
  }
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
  async function tabs() {
    const list = await tabTool.query({ url: 'https://chatgpt.com/*' });
    return list
      .map((tab) => ({
        id: tab.id,
        route: chatRoute(tab.url),
        title: (tab.title || 'ChatGPT').slice(0, 160),
      }))
      .filter((tab) => Number.isInteger(tab.id) && tab.route);
  }
  async function target(id, route) {
    const tab = await tabTool.get(id);
    if (chatRoute(tab.url) !== route) throw Error('Вкладка закрыта или чат изменился.');
    return tab;
  }
  async function send(id, type, extra = {}) {
    return messaging.sendTab(id, { type, ...extra });
  }
  async function connect(id) {
    await injectChatContent(chrome, id);
  }
  async function record(state, id, status) {
    const next = summarizeManagerSession(status);
    const previous = state.sessions[id];
    if (
      previous?.instanceId &&
      next.instanceId === previous.instanceId &&
      next.reportSequence < previous.reportSequence
    )
      return false;
    if (
      previous &&
      JSON.stringify(previous) === JSON.stringify(next) &&
      !state.queue.some((item) => item.id === Number(id))
    )
      return false;
    if (previous && activeMode(previous.mode) && next.mode === 'stopped') {
      const { history } = await preferences();
      history.unshift({ ...next, route: previous.route, endedAt: next.endedAt ?? Date.now() });
      await globalThis.managerStorage.set({ chatHistory: history.slice(0, 50) });
    }
    await profiles.promoteTemporary(state, id, previous, next);
    state.sessions[id] = next;
    if (activeMode(next.mode)) state.queue = state.queue.filter((item) => item.id !== Number(id));
    return true;
  }
  async function pump() {
    const revision = await globalThis.privacyAdmission.capture();
    if (privacyStopping || revision === null) return;
    const state = await load();
    const currentQueue = state.queue.filter((item) => item.privacyRevision === revision);
    if (currentQueue.length !== state.queue.length) {
      state.queue = currentQueue;
      await save(state);
    }
    const prefs = await preferences();
    const item = queueCandidate(state.queue, state.sessions, prefs.config.limit);
    if (!item || Date.now() < state.nextAt) {
      await scheduler.arm(state);
      return;
    }
    state.queue.shift();
    state.nextAt = Date.now() + prefs.config.stagger;
    // Persist removal before sending: no replay after worker failure.
    await save(state);
    try {
      if (!(await permissionTool.contains({ origins: ['https://chatgpt.com/*'] })))
        throw Error('Доступ к ChatGPT отозван.');
      await target(item.id, item.route);
      await connect(item.id);
      await target(item.id, item.route);
      if (privacyStopping || !(await globalThis.privacyAdmission.authorize(revision)))
        throw Error('Обработка данных остановлена.');
      const status = await send(item.id, 'START', {
        expectedRoute: item.route,
        settings: item.settings,
      });
      if (!status || status.rejected) throw Error(status?.reason || 'Нет подтверждения запуска.');
      await record(state, item.id, status);
    } catch (error) {
      await record(state, item.id, {
        mode: 'stopped',
        route: item.route,
        reason: error.message,
        phase: 'Проверьте чат',
        stateCode: 'attention',
        stopCode: 'start_unconfirmed',
        endedAt: Date.now(),
        attemptUncertain: true,
      });
    }
    await save(state);
    await scheduler.arm(state);
  }
  async function list() {
    const state = await load();
    const prefs = await preferences();
    const available = await tabs();
    const granted = await permissionTool.contains({ origins: ['https://chatgpt.com/*'] });
    // Refresh only known active controllers when the dashboard explicitly opens/refreshes.
    for (const id of Object.keys(state.sessions)) {
      if (!available.some((tab) => tab.id === Number(id))) {
        if (!granted) {
          try {
            const tab = await tabTool.get(Number(id));
            if (!tab.url || chatRoute(tab.url)) {
              available.push({
                id: Number(id),
                route: chatRoute(tab.url) || state.sessions[id].route,
                title: tab.title || 'ChatGPT',
              });
            } else {
              delete state.sessions[id];
              continue;
            }
          } catch {
            delete state.sessions[id];
            continue;
          }
        } else {
          delete state.sessions[id];
          continue;
        }
      }
      if (!activeMode(state.sessions[id].mode)) continue;
      try {
        const status = await send(Number(id), 'SESSION_STATUS');
        if (status) await record(state, id, status);
        else throw Error('Нет ответа');
      } catch (error) {
        if (/Receiving end does not exist/i.test(error?.message || '')) {
          await record(state, id, {
            ...state.sessions[id],
            mode: 'stopped',
            stateCode: 'attention',
            stopCode: 'controller_lost',
            endedAt: Date.now(),
            nextActionAt: null,
            reason: 'Контроллер больше недоступен. Запустите вручную.',
          });
        } else {
          state.sessions[id].reason = 'Связь не подтверждена. Проверьте вкладку.';
        }
      }
    }
    await save(state);
    await scheduler.arm(state);
    return {
      ...prefs,
      history: (await globalThis.managerStorage.get()).chatHistory || [],
      tabs: available,
      ...state,
    };
  }
  async function command(message) {
    const revision = await globalThis.privacyAdmission.capture();
    if (
      privacyStopping ||
      revision === null ||
      (message.privacyRevision ?? (revision === 0 ? 0 : null)) !== revision
    )
      throw Error('Обработка данных остановлена.');
    const state = await load();
    const prefs = await preferences();
    if (message.action === 'LIST') return list();
    if (message.action === 'CONFIG') {
      await globalThis.managerStorage.set({ managerConfig: managerConfig(message.config) });
    } else if (message.action === 'PROFILE') {
      await profiles.updateChat(state, prefs, message);
    } else if (message.action === 'FORGET') {
      await profiles.forget(prefs, message);
    } else if (message.action === 'PRESET') {
      await profiles.savePreset(prefs, message);
    } else if (message.action === 'START') {
      const available = await tabs();
      if (!(await permissionTool.contains({ origins: ['https://chatgpt.com/*'] })))
        throw Error('Разрешите доступ к ChatGPT.');
      const ids = [...new Set(message.ids || [])];
      if (ids.length > 100) throw Error('Выберите не более 100 чатов за один запуск.');
      for (const id of ids) {
        const tab = available.find((item) => item.id === id);
        if (
          !tab ||
          activeMode(state.sessions[id]?.mode) ||
          state.queue.some((item) => item.id === id)
        )
          continue;
        const key = sessionKey(tab.route, id);
        if (state.queue.some((item) => sessionKey(item.route, item.id) === key)) continue;
        if (
          Object.entries(state.sessions).some(
            ([otherId, session]) =>
              activeMode(session.mode) && sessionKey(session.route, otherId) === key,
          )
        )
          continue;
        const settings = profiles.resolveSettings(state, prefs, key);
        if (state.queue.length >= 100) throw Error('Очередь заполнена.');
        state.queue.push({ id, route: tab.route, settings, privacyRevision: revision });
      }
    } else if (['PAUSE', 'RESUME', 'STOP', 'STOP_ALL'].includes(message.action)) {
      const type = message.action === 'STOP_ALL' ? 'STOP' : message.action;
      const ids =
        message.action === 'STOP_ALL'
          ? Object.keys(state.sessions).map(Number)
          : [...new Set(message.ids || [])];
      if (message.action === 'STOP_ALL') state.queue = [];
      else if (type === 'STOP') state.queue = state.queue.filter((item) => !ids.includes(item.id));
      if (type !== 'STOP' && !(await globalThis.privacyAdmission.authorize(revision)))
        throw Error('Обработка данных остановлена.');
      await save(state);
      for (const id of ids) {
        const session = state.sessions[id];
        if (!session || !activeMode(session.mode)) continue;
        try {
          if (type !== 'STOP' && !(await globalThis.privacyAdmission.authorize(revision)))
            throw Error('Обработка данных остановлена.');
          const status = await send(
            id,
            type,
            type === 'STOP' ? {} : { expectedRoute: session.route },
          );
          if (!status || status.rejected) throw Error(status?.reason || 'Нет ответа');
          await record(state, id, status);
        } catch {
          // Do not assume a failed message stopped a live controller.
          session.reason = 'Команда не подтверждена. Проверьте вкладку.';
        }
      }
    } else if (message.action === 'LOG') {
      const tab = await target(message.id, message.route);
      const status = await send(tab.id, 'STATUS');
      return { logs: (status?.logs || []).slice(-1000) };
    } else if (message.action === 'CLEAR_HISTORY') {
      await globalThis.managerStorage.set({ chatHistory: [] });
    } else throw Error('Неизвестная команда.');
    await save(state);
    await scheduler.arm(state);
    return { ok: true };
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
        if (privacyStopping) return;
        const revision = await globalThis.privacyAdmission.capture();
        if (
          revision === null ||
          (message.privacyRevision ?? (revision === 0 ? 0 : null)) !== revision
        )
          throw Error('Обработка данных остановлена.');
        const state = await load();
        const snapshot = summarizeManagerSession(message.snapshot || {});
        if (sender.documentLifecycle && sender.documentLifecycle !== 'active') return;
        if (!chatRoute('https://chatgpt.com' + snapshot.route)) {
          const previous = state.sessions[sender.tab.id];
          if (
            snapshot.mode !== 'stopped' ||
            !previous ||
            previous.instanceId !== snapshot.instanceId
          )
            return;
          snapshot.route = previous.route;
        }
        // Report from an old document must not recreate a removed tab.
        try {
          const tab = await tabTool.get(sender.tab.id);
          const route = chatRoute(tab.url);
          if (
            route &&
            route !== (snapshot.route.replace(/\/+$/, '') || '/') &&
            snapshot.mode !== 'stopped'
          )
            return;
        } catch {
          return;
        }
        if (await record(state, sender.tab.id, snapshot)) await save(state);
        await scheduler.arm(state);
      }).then(
        () => respond({ ok: true }),
        () => respond({ ok: false }),
      );
      return true;
    }
    if (message?.type !== 'MANAGER' || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
    serial(() => command(message)).then(respond, (error) => respond({ error: error.message }));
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
        await record(state, id, {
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
          await record(state, id, await send(Number(id), 'STOP'));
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
