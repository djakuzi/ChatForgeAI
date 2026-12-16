import {
  orchestratorAccept,
  orchestratorDefaultWorkflow,
  orchestratorProject,
  orchestratorReport,
  orchestratorStart,
  orchestratorTask,
} from '../../src/app/domain/orchestrator/model';
import type {
  AgentStatus,
  OrchestratorProject,
  OrchestratorTask,
  StoredOrchestratorTask,
  TaskState,
  WorkflowNode,
} from '../../src/app/domain/orchestrator/model.type';

declare const input: unknown;
declare const persisted: StoredOrchestratorTask;
declare const node: WorkflowNode;

export function checkOrchestratorModel() {
  const project: OrchestratorProject = orchestratorProject(input);
  const task: OrchestratorTask = orchestratorTask(project, 'task', 'Implement');
  const next = orchestratorStart(task);
  const stored = orchestratorAccept(persisted, '{}');
  const order: number = stored.order;
  const report: string = orchestratorReport(next);
  // @ts-expect-error A template is not yet a configured workflow node.
  const workflow: WorkflowNode[] = orchestratorDefaultWorkflow();
  // @ts-expect-error New domain tasks do not yet have repository timestamps.
  task.createdAt;
  // @ts-expect-error Unknown task state.
  const state: TaskState = 'done';
  // @ts-expect-error Operator recovery is not an agent status.
  const status: AgentStatus = 'RECOVERY';
  // @ts-expect-error Release edges do not accept arbitrary statuses.
  node.transitions.PUBLISHED = 'release';
  return { order, report, workflow, state, status };
}
