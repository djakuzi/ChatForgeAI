import {
  orchestratorDefaultWorkflow,
  orchestratorProject,
} from '../../../src/app/domain/orchestrator/model';
import type { TaskState } from '../../../src/app/domain/orchestrator/model.type';
import type { TaskSummary } from '../../../src/app/domain/orchestrator/repository/orchestrator.type';
import { mountTaskView, type TaskRowsMount } from '../../../src/app/orchestrator/task-view';

export function mountOrchestratorFixture(mountRows: TaskRowsMount) {
  const events: string[] = [];
  const project = orchestratorProject({
    id: 'p',
    name: 'Проект',
    projectRoute: '/g/project',
    context: 'Fixture',
    workflow: orchestratorDefaultWorkflow().map((node) => ({
      ...node,
      chatUrl: 'https://chatgpt.com/g/project/c/' + node.id,
    })),
  });
  const task = (id: string, state: TaskState, order = 1): TaskSummary => ({
    id,
    projectId: project.id,
    title: id === 'q2' ? 'Длинное название задачи для проверки переноса строки' : id,
    state,
    order,
    createdAt: 0,
    agentId: 'manager',
    step: 1,
  });
  const view = mountTaskView(document.querySelector('main')!, (id) => events.push(id), mountRows);

  function render(scenario: string) {
    events.length = 0;
    const queued = [task('q1', 'queued'), task('q2', 'queued', 2)];
    const history = Array.from({ length: 22 }, (_, index) =>
      task('history-' + index, 'completed', index + 1),
    );
    const summaries =
      scenario === 'empty'
        ? []
        : scenario === 'history' || scenario === 'last'
          ? history
          : scenario === 'mixed'
            ? [...queued, task('failed', 'failed'), task('done', 'completed')]
            : queued;
    return view.renderList(
      { ...project, queuePaused: scenario === 'paused' },
      summaries,
      scenario === 'last' ? 8 : 0,
      scenario === 'selected' ? 'q2' : 'q1',
    );
  }

  Object.assign(globalThis, {
    renderOrchestratorFixture: render,
    orchestratorFixtureEvents: () => [...events],
  });
  render('queued');
}
