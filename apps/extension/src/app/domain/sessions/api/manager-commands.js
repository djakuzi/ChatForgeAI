'use strict';

// Invoked only by the manager's admitted sender boundary and serial executor.
/**
 * @param {import('./manager-commands.type').ManagerCommandsOptions} options
 * @returns {import('./manager-commands.type').ManagerCommands}
 */
function createManagerCommands({
  repository,
  preferences,
  readData,
  persist,
  admission,
  isStopping,
  profiles,
  sessions,
  execution,
  scheduler,
  chatRuntime,
  tabTool,
  permissionTool,
}) {
  /** @returns {Promise<import('./manager-commands.type').ManagerListResult>} */
  async function list() {
    const state = await repository.load();
    const prefs = await preferences();
    const available = await chatRuntime.listTabs();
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
        const status = await chatRuntime.send(Number(id), 'SESSION_STATUS');
        await sessions.record(state, id, requireManagerStatusReply(status, 'Нет ответа'));
      } catch (error) {
        const failure = /** @type {{message?: unknown} | null | undefined} */ (error);
        if (/Receiving end does not exist/i.test(String(failure?.message || ''))) {
          await sessions.record(state, id, {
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
    await repository.save(state);
    await scheduler.arm(state);
    return {
      ...prefs,
      history: (await readData()).chatHistory || [],
      tabs: available,
      ...state,
    };
  }
  /**
   * @param {import('./manager-commands.type').ManagerCommand} message
   * @returns {Promise<import('./manager-commands.type').ManagerCommandResult>}
   */
  async function execute(message) {
    const revision = await admission.capture();
    if (
      isStopping() ||
      revision === null ||
      (message.privacyRevision ?? (revision === 0 ? 0 : null)) !== revision
    )
      throw Error('Обработка данных остановлена.');
    const state = await repository.load();
    const prefs = await preferences();
    if (message.action === 'LIST') return list();
    if (message.action === 'CONFIG') {
      await persist({ managerConfig: managerConfig(message.config) });
    } else if (message.action === 'PROFILE') {
      await profiles.updateChat(state, prefs, message);
    } else if (message.action === 'FORGET') {
      await profiles.forget(prefs, message);
    } else if (message.action === 'PRESET') {
      await profiles.savePreset(prefs, message);
    } else if (message.action === 'START') {
      await execution.enqueue(state, prefs, message.ids, revision);
    } else if (
      message.action === 'PAUSE' ||
      message.action === 'RESUME' ||
      message.action === 'STOP' ||
      message.action === 'STOP_ALL'
    ) {
      const type = message.action === 'STOP_ALL' ? 'STOP' : message.action;
      const ids =
        message.action === 'STOP_ALL'
          ? Object.keys(state.sessions).map(Number)
          : [...new Set(message.ids || [])];
      if (message.action === 'STOP_ALL') state.queue = [];
      else if (type === 'STOP') state.queue = state.queue.filter((item) => !ids.includes(item.id));
      if (type !== 'STOP' && !(await admission.authorize(revision)))
        throw Error('Обработка данных остановлена.');
      await repository.save(state);
      for (const id of ids) {
        const session = state.sessions[id];
        if (!session || !activeMode(session.mode)) continue;
        try {
          if (type !== 'STOP' && !(await admission.authorize(revision)))
            throw Error('Обработка данных остановлена.');
          const status =
            type === 'STOP'
              ? await chatRuntime.send(id, 'STOP', {})
              : await chatRuntime.send(id, type, { expectedRoute: session.route });
          await sessions.record(state, id, requireManagerStatusReply(status, 'Нет ответа'));
        } catch {
          // Do not assume a failed message stopped a live controller.
          session.reason = 'Команда не подтверждена. Проверьте вкладку.';
        }
      }
    } else if (message.action === 'LOG') {
      const tab = await chatRuntime.requireRoute(message.id, message.route);
      if (typeof tab.id !== 'number' || !Number.isInteger(tab.id))
        throw Error('Некорректная вкладка.');
      const status = await chatRuntime.send(tab.id, 'STATUS');
      const reply = /** @type {{logs?: unknown} | null | undefined} */ (status);
      return { logs: Array.isArray(reply?.logs) ? reply.logs.slice(-1000) : [] };
    } else if (message.action === 'CLEAR_HISTORY') {
      await persist({ chatHistory: [] });
    } else throw Error('Неизвестная команда.');
    await repository.save(state);
    await scheduler.arm(state);
    return { ok: true };
  }

  return Object.freeze({ execute });
}
