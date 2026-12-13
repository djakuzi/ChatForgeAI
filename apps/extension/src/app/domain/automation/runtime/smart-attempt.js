'use strict';

// The controller owns the active attempt and the actual browser effect.
// Journal confirmation must precede counting a successful Smart Task send.
function createSmartAttemptService({
  journal,
  getToken,
  isCurrent,
  isRunning,
  checkpointState,
  setPhase,
  stop,
  refresh,
}) {
  function reserve(owned) {
    const own = getToken();
    owned.reservationStarted = true;
    setPhase('Smart Task: запись попытки', 'preparing');
    journal.request('SMART_ATTEMPT_RESERVE', own, owned, owned.attemptId).then((result) => {
      if (!isCurrent(own, owned) || !isRunning()) return;
      if (!result?.ok) {
        stop(result?.reason || 'Smart Task: запись отправки не подтверждена.');
        return;
      }
      owned.reserved = true;
      journal.setCheckpoint(null);
      refresh();
    });
  }

  function confirm(owned, ctx) {
    const own = getToken();
    owned.confirming = true;
    const checkpoint =
      journal.durableRoute(ctx) &&
      ctx.key !== owned.key &&
      ['complete', 'in_progress'].includes(ctx.state)
        ? {
            version: 1,
            route: ctx.route.path,
            turnKey: ctx.key,
            ...checkpointState(),
          }
        : null;
    journal.setCheckpoint(checkpoint ? owned.attemptId : null);
    journal
      .request('SMART_ATTEMPT_CONFIRM', own, owned, owned.attemptId, { checkpoint })
      .then((result) => {
        if (!isCurrent(own, owned)) return;
        if (!result?.ok) {
          stop(result?.reason || 'Smart Task: подтверждение не сохранено.');
          return;
        }
        owned.confirmed = true;
        refresh();
      });
  }

  return Object.freeze({ reserve, confirm });
}
