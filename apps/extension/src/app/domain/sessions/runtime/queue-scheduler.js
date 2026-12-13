'use strict';

// Own timer state only; the manager owns the queue and serializes every pump.
function createManagerQueueScheduler({ alarmTool, getConfig, isStopping, authorize, onDue }) {
  const alarm = 'multi-chat-queue';
  let timer = null;
  let timerAt = null;
  let alarmKnown = false;

  async function arm(state) {
    if (isStopping() || !(await authorize())) return;
    if (!state.queue.length && alarmKnown && timerAt === null) return;
    const config = state.queue.length ? await getConfig() : null;
    const candidate = config && queueCandidate(state.queue, state.sessions, config.limit);
    const when = candidate ? state.nextAt : null;
    if (timer !== null && timerAt === when) return;
    clearTimeout(timer);
    timer = null;
    timerAt = when;
    await alarmTool.clear(alarm);
    alarmKnown = true;
    if (!candidate) return;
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
    clearTimeout(timer);
    timer = timerAt = null;
    await alarmTool.clear(alarm);
    alarmKnown = true;
  }

  function onAlarm(event) {
    if (event.name === alarm) {
      clearTimeout(timer);
      timer = null;
      timerAt = null;
      onDue();
    }
  }

  return Object.freeze({ arm, cancel, onAlarm });
}
