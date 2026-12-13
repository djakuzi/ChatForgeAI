import type { AutomationTimerOptions, AutomationTimers, TimerHandle } from './type';

// Own the two independent timers; the controller owns the absolute deadline and run state.
export function createAutomationTimers({
  now,
  setTimer,
  clearTimer,
  getDeadline,
  isStopped,
  onExpire,
  onRefresh,
}: AutomationTimerOptions): AutomationTimers {
  let deadlineTimer: TimerHandle | null = null;
  let timer: TimerHandle | null = null;
  let scheduledAt: number | null = null;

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

  function schedule(when: number) {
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
