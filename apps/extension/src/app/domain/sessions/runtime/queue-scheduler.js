'use strict';

// Own timer state only; the manager owns the queue and serializes every pump.
/**
 * @param {import('./queue-scheduler.type').QueueSchedulerOptions} options
 * @returns {import('./queue-scheduler.type').QueueScheduler}
 */
function createManagerQueueScheduler({ alarmTool, getConfig, isStopping, authorize, onDue }) {
  const alarm = 'multi-chat-queue';
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;
  /** @type {number | null} */
  let timerAt = null;
  let alarmKnown = false;

  /** @param {import('../type').SessionState} state */
  async function arm(state) {
    if (isStopping() || !(await authorize())) return;
    if (!state.queue.length && alarmKnown && timerAt === null) return;
    const config = state.queue.length ? await getConfig() : null;
    const candidate = config && queueCandidate(state.queue, state.sessions, config.limit);
    const when = candidate ? state.nextAt : null;
    if (timer !== null && timerAt === when) return;
    clearTimeout(timer ?? undefined);
    timer = null;
    timerAt = when;
    await alarmTool.clear(alarm);
    alarmKnown = true;
    if (!candidate || when === null) return;
    const delay = Math.max(0, when - Date.now());
    // One-shot alarm survives worker suspension; short timer is best effort.
    await alarmTool.scheduleOnce(alarm, Date.now() + Math.max(30000, delay));
    timer = setTimeout(() => {
      timer = null;
      timerAt = null;
      onDue();
    }, delay);
  }

  async function cancel() {
    clearTimeout(timer ?? undefined);
    timer = timerAt = null;
    await alarmTool.clear(alarm);
    alarmKnown = true;
  }

  /** @param {Pick<import('../../../../core/platform/tool/alarms/type').AlarmEvent, 'name'>} event */
  function onAlarm(event) {
    if (event.name === alarm) {
      clearTimeout(timer ?? undefined);
      timer = null;
      timerAt = null;
      onDue();
    }
  }

  return Object.freeze({ arm, cancel, onAlarm });
}
