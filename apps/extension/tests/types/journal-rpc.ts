import { smartAttempt } from '../../src/app/domain/automation/smart/journal-rpc';
import type {
  JournalRpcCandidate,
  JournalTabSender,
} from '../../src/app/domain/automation/smart/journal-rpc.type';

export async function checkJournalRpc(sender: JournalTabSender, request: JournalRpcCandidate) {
  const reply = await smartAttempt(request, sender);
  // @ts-expect-error Worker journal does not dispatch START.
  await smartAttempt({ type: 'START' }, sender);
  // @ts-expect-error Journal sender requires a numeric tab ID.
  await smartAttempt(request, { tab: { id: '1' } });
  // @ts-expect-error Candidate checkpoint must be validated before use.
  const checkpoint: { route: string } = request.checkpoint;
  // @ts-expect-error Returned checkpoint is not a validated checkpoint.
  const result: { route: string } = reply.checkpoint;
  // @ts-expect-error View metadata does not expose prompt settings.
  reply.record?.settings;
  return { checkpoint, result };
}
