import type {
  ManagerSession,
  QueuedSession,
  SessionServiceOptions,
  SessionState,
} from '../../src/app/domain/sessions/type';
import type { StorageRecord } from '../../src/core/platform/tool/storage/type';

declare const storage: StorageRecord;
declare const options: SessionServiceOptions;
declare const input: unknown;

export async function checkSessionModel() {
  const repository = createSessionStateRepository(storage);
  const state: SessionState = await repository.load();
  const config = managerConfig(input);
  const candidate: QueuedSession | null = queueCandidate(state.queue, state.sessions, config.limit);
  const summary: ManagerSession = summarizeManagerSession(input);
  const service = createSessionService({ ...options, repository });
  await service.record(state, 1, input);
  await repository.save(state);
  // @ts-expect-error Queue may be empty or at its concurrency limit.
  const next: QueuedSession = candidate;
  // @ts-expect-error Session summaries do not expose DOM references.
  summary.editor;
  // @ts-expect-error Session summaries do not expose full controller diagnostics.
  summary.logs;
  // @ts-expect-error Session revision must be numeric.
  state.revision = '1';
  // @ts-expect-error A report requires a sender with a numeric tab ID.
  await service.report({}, { tab: { id: '1' } });
  return { next, summary };
}
