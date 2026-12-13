import { createQueueExecutionService } from '../../src/app/domain/sessions/runtime/queue-execution';
import { createManagerQueueScheduler } from '../../src/app/domain/sessions/runtime/queue-scheduler';
import type { QueueExecutionOptions } from '../../src/app/domain/sessions/runtime/queue-execution.type';
import type { QueueSchedulerOptions } from '../../src/app/domain/sessions/runtime/queue-scheduler.type';
import type { ManagerPreferences, SessionState } from '../../src/app/domain/sessions/type';

declare const schedulerOptions: QueueSchedulerOptions;
declare const executionOptions: QueueExecutionOptions;
declare const state: SessionState;
declare const prefs: ManagerPreferences;

export async function checkQueueContracts() {
  const scheduler = createManagerQueueScheduler(schedulerOptions);
  const execution = createQueueExecutionService({ ...executionOptions, scheduler });
  await execution.enqueue(state, prefs, [1, 2], 0);
  await scheduler.arm(state);
  scheduler.onAlarm({ name: 'multi-chat-queue' });
  await execution.pump();
  await scheduler.cancel();
  // @ts-expect-error Tab IDs are numeric.
  await execution.enqueue(state, prefs, ['1'], 0);
  // @ts-expect-error A queued launch requires a consent revision.
  await execution.enqueue(state, prefs, [1], null);
  const payload = { expectedRoute: '/', settings: DEFAULTS };
  // @ts-expect-error Only the START command belongs to the queue transport.
  await executionOptions.chatRuntime.send(1, 'STOP', payload);
  // @ts-expect-error Scheduler accepts the session state, not the queue array.
  await scheduler.arm(state.queue);
  // @ts-expect-error The alarm requires a name.
  scheduler.onAlarm({ scheduledTime: 0 });
}
