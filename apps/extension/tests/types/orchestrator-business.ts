import {
  orchestratorBusinessApi,
  orchestratorSummary,
} from '../../src/app/domain/orchestrator/repository/business-api';
import type { StoredOrchestratorTask } from '../../src/app/domain/orchestrator/model.type';
import type {
  OrchestratorBusinessOptions,
  OrchestratorRepository,
  TaskSummary,
} from '../../src/app/domain/orchestrator/repository/orchestrator.type';

declare const options: OrchestratorBusinessOptions;
declare const task: StoredOrchestratorTask;

export async function checkOrchestratorBusiness() {
  const repository: OrchestratorRepository = orchestratorBusinessApi(options);
  const summary: TaskSummary = orchestratorSummary(task);
  const started = await repository.startNext('project');
  const stored: StoredOrchestratorTask = await repository.claimAutoTurn('task', 1, 'token');
  await repository.finishAutoTurn('task', 'token');
  await repository.verifyGitHub('task', 1);
  // @ts-expect-error A queue may be empty or paused.
  const next: StoredOrchestratorTask = started;
  // @ts-expect-error A summary cannot be persisted as a complete task.
  await options.write((tx) => tx.putTask(summary));
  // @ts-expect-error The API requires a claim token.
  await repository.claimAutoTurn('task', 1);
  // @ts-expect-error A repository must receive a validated recovery action.
  await repository.recover('task', 1, 'restart', 'reason');
  // @ts-expect-error Release verification evidence is not an agent result.
  await repository.accept('task', { method: 'github' });
  return { next, stored };
}
