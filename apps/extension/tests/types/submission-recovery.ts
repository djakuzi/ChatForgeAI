import { createSubmissionService } from '../../src/app/domain/automation/runtime/submission';
import { createTechnicalRecoveryService } from '../../src/app/domain/automation/runtime/technical-recovery';
import type { ChatContext } from '../../src/core/integrations/chatgpt/type';
import type { SubmissionOptions } from '../../src/app/domain/automation/runtime/submission.type';
import type { TechnicalRecoveryOptions } from '../../src/app/domain/automation/runtime/technical-recovery.type';
import type {
  EffectRequest,
  RecoveryState,
  SubmissionAttempt,
} from '../../src/app/domain/automation/runtime/type';

declare const submissionOptions: SubmissionOptions;
declare const recoveryOptions: TechnicalRecoveryOptions;
declare const ctx: ChatContext;
declare const permit: EffectRequest;
declare const attempt: SubmissionAttempt;
declare const recovery: RecoveryState;

export function checkSubmissionRecovery() {
  const submission = createSubmissionService(submissionOptions);
  const technical = createTechnicalRecoveryService(recoveryOptions);
  submission.send(ctx, 'next', 'smart-continue');
  const handled: boolean = submission.advance(ctx, 100, permit);
  const recovered: boolean = technical.inspect(ctx, 100, null, permit);
  technical.resume(() => 100, 5);
  submission.release();
  technical.clear();
  // @ts-expect-error The current attempt may be absent.
  const id: string = submission.current().attemptId;
  // @ts-expect-error Recovery state is not submission evidence.
  submissionOptions.recordSubmission(recovery);
  // @ts-expect-error A submission attempt cannot authorize a retry.
  recoveryOptions.authorizeEffect('retry', attempt);
  // @ts-expect-error Recovery inspection requires a real effect request.
  technical.inspect(ctx, 100, null, true);
  // @ts-expect-error Only supported submission kinds are accepted.
  submission.send(ctx, 'next', 'retry');
  return { handled, recovered, id };
}
