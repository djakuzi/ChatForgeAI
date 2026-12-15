import {
  orchestratorDefaultWorkflow,
  orchestratorProject,
  orchestratorStart,
  orchestratorTask,
} from '../../../src/app/domain/orchestrator/model';
import type {
  StoredOrchestratorTask,
  TaskState,
} from '../../../src/app/domain/orchestrator/model.type';
import type { TaskSummary } from '../../../src/app/domain/orchestrator/repository/orchestrator.type';
import {
  mountTaskView,
  type ArtifactOptionsRender,
  type TaskHeaderMount,
  type TaskRowsMount,
} from '../../../src/app/view/orchestrator/task-view';

import { mountEditorFixture } from './editor-fixture';

export function mountOrchestratorFixture(
  mountRows: TaskRowsMount,
  mountHeader: TaskHeaderMount,
  renderArtifactOptions: ArtifactOptionsRender,
) {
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
  const view = mountTaskView(
    document.querySelector('main')!,
    (id) => events.push(id),
    mountRows,
    mountHeader,
    renderArtifactOptions,
  );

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

  let previous: StoredOrchestratorTask | null = null;
  document.querySelector('#artifact-select')!.addEventListener('change', () => {
    view.renderArtifact(previous);
  });

  function renderDetail(scenario: string) {
    const base = orchestratorTask(project, 'detail', 'Проверить задачу и сохранить артефакты.');
    const current: StoredOrchestratorTask = {
      ...(scenario === 'queued' ? base : orchestratorStart(base)),
      order: 2,
      createdAt: 0,
    };
    if (scenario === 'next') current.step = 2;
    if (scenario === 'claimed')
      current.autoTurn = { step: current.step, token: 'fixture', active: true, startedAt: 0 };
    if (scenario === 'preflight') {
      current.agentId = 'release';
      current.config.githubRepo = 'owner/repo';
      current.config.githubWorkflows = ['verify.yml'];
      current.config.semver = true;
      current.releasePlan = { baseTag: 'v1.0.0', bump: 'patch', targetTag: 'v1.0.1' };
      current.revision = 'approved-revision';
    }
    if (scenario === 'blocked' || scenario === 'failed') {
      current.state = scenario;
      current.reason = 'Требуется подтверждение результата.';
    }
    if (scenario === 'rotation') current.state = 'awaiting_session';
    if (scenario === 'verification') current.state = 'awaiting_verification';
    if (scenario === 'completed') {
      current.state = 'completed';
      current.verification = { method: 'manual', evidence: 'Проверено', at: 0 };
      current.artifacts.push({
        step: 1,
        agentId: 'manager',
        status: 'COMPLETE',
        output: 'Результат',
        source: 'agent',
      });
    }
    if (scenario.startsWith('artifact-')) {
      current.state = 'completed';
      current.step = scenario === 'artifact-many' ? 3 : 4;
      current.artifacts.push({
        step: 1,
        agentId: 'manager',
        status: 'COMPLETE',
        output: 'Первый результат',
        source: 'agent',
      });
      if (scenario !== 'artifact-shrink')
        current.artifacts.push({
          step: 2,
          agentId: 'planner',
          status: 'RECOVERY',
          output: 'Второй результат',
          source: 'operator',
        });
    }
    view.renderTask(current, previous, scenario === 'auto');
    previous = current;
  }

  Object.assign(globalThis, {
    renderOrchestratorDetail: renderDetail,
    renderOrchestratorFixture: render,
    orchestratorFixtureEvents: () => [...events],
  });
  render('queued');
  mountEditorFixture(project);
}
