import { createOrchestratorAccess } from '../../src/app/domain/orchestrator/api/orchestrator-access';
import type {
  OrchestratorAccessOptions,
  OrchestratorDataRequest,
} from '../../src/app/domain/orchestrator/api/orchestrator-access.type';
import type {
  OrchestratorReadTransaction,
  OrchestratorRepository,
  OrchestratorTransactions,
  TaskSummary,
} from '../../src/app/domain/orchestrator/repository/orchestrator.type';

declare const options: OrchestratorAccessOptions;
declare const repository: OrchestratorRepository;
declare const transactions: OrchestratorTransactions;
declare const reader: OrchestratorReadTransaction;

export async function checkOrchestratorAccess() {
  const access = createOrchestratorAccess(options);
  const summaries: TaskSummary[] = await repository.tasks('project');
  const next = orchestratorNext(summaries, 'project');
  await transactions.read((tx) => tx.projects());
  const message: OrchestratorDataRequest = {
    type: 'ORCHESTRATOR_DATA',
    privacyRevision: 1,
    operation: 'verifyGitHub',
    args: ['task', 2],
  };
  const reply: unknown = await access.execute(1, message.operation, message.args);
  // @ts-expect-error Raw replies are not validated domain objects.
  reply.state;
  // @ts-expect-error Read transactions cannot mutate records.
  reader.removeProject('project');
  // @ts-expect-error Summary records do not expose agent artifacts.
  summaries[0].artifacts;
  // @ts-expect-error Session replacement requires explicit membership.
  await repository.replaceSession('task', 2, 'chat', false);
  // @ts-expect-error A verification call requires a task id and step.
  const invalid: OrchestratorDataRequest = { ...message, args: ['task'] };
  return { next, invalid };
}
