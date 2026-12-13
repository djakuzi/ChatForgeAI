import { createEffectAdmission } from '../../src/app/domain/automation/runtime/effect-admission';
import { createAutomationTimers } from '../../src/app/domain/automation/runtime/timers';
import type {
  AutomationRunState,
  AutomationTimerOptions,
  EffectAdmissionOptions,
  EffectRequest,
  PendingTurn,
  RecoveryState,
  SubmissionAttempt,
} from '../../src/app/domain/automation/runtime/type';

declare const run: AutomationRunState;
declare const pending: PendingTurn;
declare const attempt: SubmissionAttempt;
declare const recovery: RecoveryState;
declare const options: EffectAdmissionOptions;
declare const timerOptions: AutomationTimerOptions;

export function checkRuntimeContracts() {
  const timers = createAutomationTimers(timerOptions);
  const next: number | null = timers.scheduledAt();
  const admission = createEffectAdmission(options);
  admission.authorize('submit', attempt);
  admission.authorize('retry', recovery);
  admission.cancel();
  // @ts-expect-error Retry must not use a submission attempt.
  admission.authorize('retry', attempt);
  // @ts-expect-error Send must not use recovery evidence.
  admission.authorize('submit', recovery);
  // @ts-expect-error A deadline may be absent.
  const deadline: number = run.deadlineAt;
  // @ts-expect-error Observed pending evidence is not a submission attempt.
  admission.authorize('submit', pending);
  return { next, deadline };
}

export function inspectPermit(permit: EffectRequest) {
  if (permit.kind === 'submit') {
    return permit.subject.attemptId;
  }
  // @ts-expect-error Retry evidence does not have a submission identifier.
  const id = permit.subject.attemptId;
  return { retrying: permit.subject.retrying, id };
}
