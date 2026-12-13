import { createSmartAttemptService } from '../../src/app/domain/automation/runtime/smart-attempt';
import { createSmartJournalService } from '../../src/app/domain/automation/runtime/smart-journal';
import type { ChatContext } from '../../src/core/integrations/chatgpt/type';
import type { SmartAttemptOptions } from '../../src/app/domain/automation/runtime/smart-attempt.type';
import type { SmartJournalOptions } from '../../src/app/domain/automation/runtime/smart-journal.type';
import type { SubmissionAttempt } from '../../src/app/domain/automation/runtime/type';

declare const options: SmartJournalOptions;
declare const attemptOptions: SmartAttemptOptions;
declare const ctx: ChatContext;
declare const owned: SubmissionAttempt;

export async function checkSmartJournal() {
  const journal = createSmartJournalService(options);
  const service = createSmartAttemptService(attemptOptions);
  service.reserve(owned);
  service.confirm(owned, ctx);
  await journal.request('SMART_ATTEMPT_RESERVE', 'token', ctx, 'attempt');
  await journal.request('SMART_ATTEMPT_CONFIRM', 'token', ctx, 'attempt', { checkpoint: null });
  const reply = await journal.request('SMART_CHECKPOINT_TAKE', 'token', ctx, null, {
    expectedAttemptId: 'attempt',
    turnKey: ctx.key,
  });
  const canonical: string | null = journal.durableRoute(ctx) ? ctx.route.id : null;
  // @ts-expect-error Reservation must identify an attempt.
  await journal.request('SMART_ATTEMPT_RESERVE', 'token', ctx, null);
  // @ts-expect-error Confirmation requires an explicit checkpoint candidate or null.
  await journal.request('SMART_ATTEMPT_CONFIRM', 'token', ctx, 'attempt');
  // @ts-expect-error Clear requires an expected attempt id.
  await journal.request('SMART_CHECKPOINT_CLEAR', 'token', ctx, null, {});
  const review = { acknowledged: false, expectedAttemptId: null };
  // @ts-expect-error Review requires explicit acknowledgement.
  await journal.request('SMART_ATTEMPT_REVIEW', 'token', ctx, null, review);
  // @ts-expect-error A received checkpoint is unvalidated.
  const key = reply?.checkpoint.turnKey;
  return { canonical, key };
}
