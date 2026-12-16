// Test-only reference for the pre-Vue DOM projection.
import { button, element, selectOption } from '../../../src/app/view/orchestrator/orchestrator-dom';
import type {
  ArtifactOptionsRender,
  TaskHeaderMount,
  TaskRowsMount,
} from '../../../src/app/view/orchestrator/task-view';

export const mountNativeTaskRows: TaskRowsMount = (list, onSelect) => {
  return (rows) => {
    list.replaceChildren();
    if (!rows.length) list.append(element('p', 'Задач пока нет.', 'manager-empty'));
    for (const task of rows) {
      const item = button('', () => onSelect(task.id));
      item.classList.add('orchestrator-task');
      item.setAttribute('aria-pressed', String(task.selected));
      item.append(element('strong', task.title), element('span', task.status));
      list.append(item);
    }
  };
};

export const mountNativeTaskHeader: TaskHeaderMount = (root) => {
  const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  return (view) => {
    $('#task-heading').textContent = view.heading;
    $('#task-state').textContent = view.status;
    $('#task-reason').textContent = view.reason;
    $('#original-task').textContent = view.prompt;
    $('#task-metrics').textContent = view.metrics;
    $('#task-revision').textContent = view.revision;
    $('#task-release-plan').hidden = view.releasePlanHidden;
    $('#task-release-plan').textContent = view.releasePlan;
    const workflow = $('#task-workflow');
    workflow.replaceChildren();
    for (const agent of view.workflow) {
      const item = element('span', agent.name);
      if (agent.active) item.dataset.active = 'true';
      workflow.append(item);
    }
  };
};

export const renderNativeArtifactOptions: ArtifactOptionsRender = (select, options) => {
  select.replaceChildren();
  for (const option of options) select.append(selectOption(option.value, option.label));
};
