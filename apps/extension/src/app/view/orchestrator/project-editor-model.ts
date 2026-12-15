import { orchestratorDefaultWorkflow } from '../../domain/orchestrator/model';
import type { WorkflowTemplate } from '../../domain/orchestrator/model.type';
import type {
  StoredOrchestratorProject,
} from '../../domain/orchestrator/repository/orchestrator.type';

export type DraftNode = WorkflowTemplate & { chatUrl?: string };

export function orchestratorDraftNodes(existing?: StoredOrchestratorProject): DraftNode[] {
  const nodes = structuredClone(existing?.workflow || orchestratorDefaultWorkflow());
  if (existing && existing.start !== nodes[0].id) {
    const index = nodes.findIndex((node) => node.id === existing.start);
    nodes.unshift(nodes.splice(index, 1)[0]);
  }
  return nodes;
}

export function orchestratorAgentSummary(agent: DraftNode, nodes: DraftNode[]) {
  return {
    name: agent.name || 'Без названия',
    assigned: Boolean(agent.chatUrl),
    chat: agent.chatUrl ? 'Чат назначен' : 'Нужен чат',
    transition: Object.entries(agent.transitions)
      .map(([status, target]) => {
        if (status === 'RELEASED') return 'Завершение';
        const next = nodes.find((node) => node.id === target);
        return (
          (status === 'CHANGES_REQUIRED' ? 'Исправления: ' : 'Далее: ') +
          (next?.name || 'Не задано')
        );
      })
      .join(' · '),
  };
}

export function orchestratorTransitionOptions(status: string, nodes: DraftNode[]) {
  return nodes
    .filter((node) => status !== 'CHANGES_REQUIRED' || node.kind === 'developer')
    .map((node) => ({ value: node.id, label: node.name || node.id }));
}

export function orchestratorWorkflowFiles(value: string) {
  return value
    .split(/\r?\n/)
    .map((file) => file.trim())
    .filter(Boolean);
}
