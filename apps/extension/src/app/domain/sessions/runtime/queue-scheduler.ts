import type { AlarmEvent } from '../../../../core/platform/tool/alarms/type';
import { queueCandidate } from '../model';
import type { SessionState } from '../type';
import type { QueueScheduler, QueueSchedulerOptions } from './queue-scheduler.type';

// Own timer state only; the manager owns the queue and serializes every pump.
export function createManagerQueueScheduler({
  alarmTool,
  getConfig,
  isStopping,
  authorize,
  onDue,
}: QueueSchedulerOptions): QueueScheduler {
  const alarm = 'multi-chat-queue';
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timerAt: number | null = null;
  let alarmKnown = false;

  async function arm(state: SessionState) {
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

  function onAlarm(event: Pick<AlarmEvent, 'name'>) {
    if (event.name === alarm) {
      clearTimeout(timer ?? undefined);
      timer = null;
      timerAt = null;
      onDue();
    }
  }

  return Object.freeze({ arm, cancel, onAlarm });
}
