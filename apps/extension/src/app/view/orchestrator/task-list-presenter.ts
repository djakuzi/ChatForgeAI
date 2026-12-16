import { orchestratorNext } from '../../domain/orchestrator/model';
import type { TaskState } from '../../domain/orchestrator/model.type';
import { orchestratorTerminal } from '../../domain/orchestrator/repository/business-api';
import type {
  StoredOrchestratorProject,
  TaskSummary,
} from '../../domain/orchestrator/repository/orchestrator.type';

export const orchestratorTaskStatuses: Record<TaskState, string> = {
  queued: 'В очереди',
  running: 'Ожидает результат агента',
  awaiting_session: 'Требуется новый чат',
  awaiting_verification: 'Релиз заявлен, не проверен',
  blocked: 'Заблокирована',
  failed: 'Ошибка',
  completed: 'Завершена',
  cancelled: 'Остановлена',
};

const pageSize = 20;

export function orchestratorTaskList(
  project: StoredOrchestratorProject,
  summaries: TaskSummary[],
  page: number,
  selectedId?: string,
) {
  const pending = summaries.filter((item) => !orchestratorTerminal(item.state));
  const ordered = [
    ...pending,
    ...summaries.filter((item) => orchestratorTerminal(item.state)).reverse(),
  ];
  const count = Math.max(1, Math.ceil(ordered.length / pageSize));
  const currentPage = Math.min(page, count - 1);
  return {
    locked: pending.length > 0,
    title: project.name,
    summary:
      'В очереди: ' +
      summaries.filter((item) => item.state === 'queued').length +
      ' · Всего задач: ' +
      summaries.length +
      (project.queuePaused ? ' · Очередь приостановлена' : ''),
    startLabel: project.queuePaused ? 'Возобновить очередь' : 'Начать следующую',
    startDisabled: !orchestratorNext(summaries, project.id),
    page: currentPage,
    pageLabel: currentPage + 1 + ' / ' + count,
    previousDisabled: currentPage === 0,
    nextDisabled: currentPage + 1 >= count,
    rows: ordered.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((task) => ({
      id: task.id,
      title: task.title,
      status: orchestratorTaskStatuses[task.state] || task.state,
      selected: selectedId === task.id,
    })),
  };
}
