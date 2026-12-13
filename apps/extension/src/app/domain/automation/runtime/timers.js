'use strict';

// Own the two independent timers; the controller owns the absolute deadline and run state.
/**
 * @param {import('./type').AutomationTimerOptions} options
 * @returns {import('./type').AutomationTimers}
 */
function createAutomationTimers({
  now,
  setTimer,
  clearTimer,
  getDeadline,
  isStopped,
  onExpire,
  onRefresh,
}) {
  /** @type {import('./type').TimerHandle | null} */
  let deadlineTimer = null;
  /** @type {import('./type').TimerHandle | null} */
  let timer = null;
  /** @type {number | null} */
  let scheduledAt = null;

  function timeExpired() {
    const deadline = getDeadline();
    if (deadline === null || now() < deadline) return false;
    onExpire();
    return true;
  }

  function clearDeadline() {
    clearTimer(deadlineTimer);
    deadlineTimer = null;
  }

  function armDeadline() {
    clearTimer(deadlineTimer);
    const deadline = getDeadline();
    if (deadline === null || isStopped()) return;
    deadlineTimer = setTimer(
      () => {
        if (!timeExpired()) armDeadline();
      },
      Math.max(0, deadline - now()),
    );
  }

  function clock() {
    clearTimer(timer);
    timer = null;
    scheduledAt = null;
  }

  /** @param {number} when */
  function schedule(when) {
    if (timer !== null && scheduledAt === when) return;
    clock();
    scheduledAt = when;
    timer = setTimer(
      () => {
        timer = null;
        scheduledAt = null;
        onRefresh();
      },
      Math.max(0, when - now()),
    );
  }

  return Object.freeze({
    timeExpired,
    clearDeadline,
    armDeadline,
    clock,
    schedule,
    scheduledAt: () => scheduledAt,
  });
}
