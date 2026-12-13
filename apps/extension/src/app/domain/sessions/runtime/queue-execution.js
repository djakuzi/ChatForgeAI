'use strict';

// The caller owns serialization and admission of commands. Pump rechecks admission before START.
/**
 * @param {import('./queue-execution.type').QueueExecutionOptions} options
 * @returns {import('./queue-execution.type').QueueExecution}
 */
function createQueueExecutionService({
  repository,
  preferences,
  profiles,
  sessions,
  scheduler,
  chatRuntime,
  permissionTool,
  admission,
  isStopping,
}) {
  /**
   * @param {import('../type').SessionState} state
   * @param {import('../type').ManagerPreferences} prefs
   * @param {readonly number[] | null | undefined} ids
   * @param {number} revision
   */
  async function enqueue(state, prefs, ids, revision) {
    const available = await chatRuntime.listTabs();
    if (!(await permissionTool.contains({ origins: ['https://chatgpt.com/*'] })))
      throw Error('Разрешите доступ к ChatGPT.');
    const selected = [...new Set(ids || [])];
    if (selected.length > 100) throw Error('Выберите не более 100 чатов за один запуск.');
    for (const id of selected) {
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
  }

  async function pump() {
    const revision = await admission.capture();
    if (isStopping() || revision === null) return;
    const state = await repository.load();
    const currentQueue = state.queue.filter((item) => item.privacyRevision === revision);
    if (currentQueue.length !== state.queue.length) {
      state.queue = currentQueue;
      await repository.save(state);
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
    await repository.save(state);
    try {
      if (!(await permissionTool.contains({ origins: ['https://chatgpt.com/*'] })))
        throw Error('Доступ к ChatGPT отозван.');
      await chatRuntime.requireRoute(item.id, item.route);
      await chatRuntime.connect(item.id);
      await chatRuntime.requireRoute(item.id, item.route);
      if (isStopping() || !(await admission.authorize(revision)))
        throw Error('Обработка данных остановлена.');
      const status = await chatRuntime.send(item.id, 'START', {
        expectedRoute: item.route,
        settings: item.settings,
      });
      if (!status || typeof status !== 'object' || Array.isArray(status))
        throw Error('Нет подтверждения запуска.');
      const reply = /** @type {Record<string, unknown>} */ (status);
      if (reply.rejected) throw Error(String(reply.reason || 'Нет подтверждения запуска.'));
      if (!activeMode(reply.mode) && reply.mode !== 'stopped')
        throw Error('Нет подтверждения запуска.');
      await sessions.record(state, item.id, status);
    } catch (error) {
      const failure = /** @type {{message?: unknown} | null | undefined} */ (error);
      await sessions.record(state, item.id, {
        mode: 'stopped',
        route: item.route,
        reason: failure?.message,
        phase: 'Проверьте чат',
        stateCode: 'attention',
        stopCode: 'start_unconfirmed',
        endedAt: Date.now(),
        attemptUncertain: true,
      });
    }
    await repository.save(state);
    await scheduler.arm(state);
  }

  return Object.freeze({ enqueue, pump });
}
