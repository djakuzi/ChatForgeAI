'use strict';

// Own the stop barrier and lifecycle reactions; share the manager's serial executor.
function createManagerLifecycle({
  repository,
  serial,
  admission,
  sessions,
  scheduler,
  chatRuntime,
}) {
  let privacyStopping = false;

  // Drain the manager's own serialization before stopping controllers. Never hold the
  // lease mutex across tab messages. No automatic rearm after a privacy stop.
  function drain() {
    privacyStopping = true;
    return serial(async () => {
      const state = await repository.load();
      state.queue = [];
      state.nextAt = 0;
      await repository.save(state);
      await scheduler.cancel();
      return Object.entries(state.sessions)
        .filter(([, session]) => activeMode(session.mode))
        .map(([id]) => Number(id));
    });
  }
  // No scheduling, profile deletion or history writes during denied-state cleanup.
  function reset() {
    return serial(async () => {
      if (!privacyStopping) return false;
      const state = await repository.load();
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
      await repository.save(state);
      privacyStopping = false;
      return true;
    });
  }

  function remove(id) {
    serial(async () => {
      if (privacyStopping || !(await admission.authorize())) return;
      const state = await repository.load();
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
      await repository.save(state);
      await scheduler.arm(state);
    }).catch(() => {});
  }
  function onUpdated(id, change) {
    if (change.status === 'loading' || change.discarded === true) remove(id);
    else if (change.url) {
      serial(async () => {
        if (privacyStopping || !(await admission.authorize())) return;
        const state = await repository.load();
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
        await repository.save(state);
        await scheduler.arm(state);
      }).catch(() => {});
    }
  }
  function onPermissionRemoved(permissions) {
    if (!permissions.origins?.includes('https://chatgpt.com/*')) return;
    serial(async () => {
      if (privacyStopping) return;
      const state = await repository.load();
      state.queue = [];
      for (const [id, session] of Object.entries(state.sessions)) {
        if (!activeMode(session.mode)) continue;
        try {
          await sessions.record(state, id, await chatRuntime.send(Number(id), 'STOP'));
        } catch {
          session.reason = 'Доступ отозван. Проверьте вкладку.';
        }
      }
      await repository.save(state);
      await scheduler.arm(state);
    }).catch(() => {});
  }

  return Object.freeze({
    isStopping: () => privacyStopping,
    drain,
    reset,
    remove,
    onUpdated,
    onPermissionRemoved,
  });
}
