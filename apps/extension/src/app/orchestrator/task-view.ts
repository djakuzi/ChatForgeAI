import type { StoredOrchestratorTask } from '../domain/orchestrator/model.type';
import type {
  StoredOrchestratorProject,
  TaskSummary,
} from '../domain/orchestrator/repository/orchestrator.type';
import { resetUiFieldErrors } from '../theme';
import { orchestratorArtifact, orchestratorArtifactList } from './artifact-presenter';
import { button, element, selectOption } from './orchestrator-dom';
import { orchestratorTaskDetail } from './task-detail-presenter';
import { orchestratorTaskList } from './task-list-presenter';

type TaskControls = Record<
  '#replacement-chat' | '#rotation-membership' | '#recovery-confirm',
  HTMLInputElement
> &
  Record<
    | '#artifact-output'
    | '#prepared-prompt'
    | '#handoff-result'
    | '#release-evidence'
    | '#recovery-reason',
    HTMLTextAreaElement
  > &
  Record<'#artifact-select' | '#recovery-action', HTMLSelectElement> &
  Record<
    | '#edit-project'
    | '#delete-project'
    | '#start-next'
    | '#prev-page'
    | '#next-page'
    | '#copy-artifact'
    | '#auto-run',
    HTMLButtonElement
  >;

export type TaskRows = ReturnType<typeof orchestratorTaskList>['rows'];
export type TaskRowsMount = (
  root: HTMLElement,
  onSelect: (id: string) => void,
) => (rows: TaskRows) => void;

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

export type TaskHeader = Pick<
  ReturnType<typeof orchestratorTaskDetail>,
  | 'heading'
  | 'status'
  | 'reason'
  | 'prompt'
  | 'metrics'
  | 'revision'
  | 'releasePlanHidden'
  | 'releasePlan'
  | 'workflow'
>;
export type TaskHeaderMount = (root: HTMLElement) => (view: TaskHeader) => void;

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

export type ArtifactOptions = ReturnType<typeof orchestratorArtifactList>['options'];
export type ArtifactOptionsRender = (select: HTMLSelectElement, options: ArtifactOptions) => void;

export const renderNativeArtifactOptions: ArtifactOptionsRender = (select, options) => {
  select.replaceChildren();
  for (const option of options) select.append(selectOption(option.value, option.label));
};

export function mountTaskView(
  root: HTMLElement,
  onSelect: (id: string) => void,
  mountRows: TaskRowsMount,
  mountHeader: TaskHeaderMount,
  renderArtifactOptions: ArtifactOptionsRender = renderNativeArtifactOptions,
) {
  const $ = <K extends string>(selector: K) =>
    root.querySelector<HTMLElement>(selector) as K extends keyof TaskControls
      ? TaskControls[K]
      : HTMLElement;

  const renderRows = mountRows($('#task-list'), onSelect);
  const renderHeader = mountHeader($('#task-detail'));

  function renderList(
    current: StoredOrchestratorProject | undefined,
    summaries: TaskSummary[],
    page: number,
    selectedId?: string,
  ) {
    $('#project-view').hidden = !current;
    $('.project-selection').hidden = !current;
    $('#project-empty').hidden = Boolean(current);
    $('#project-locked-hint').hidden = true;
    $('#edit-project').disabled = !current;
    $('#delete-project').disabled = !current;
    if (!current) return page;
    const view = orchestratorTaskList(current, summaries, page, selectedId);
    $('#edit-project').disabled = view.locked;
    $('#delete-project').disabled = view.locked;
    $('#project-locked-hint').hidden = !view.locked;
    $('#project-title').textContent = view.title;
    $('#queue-summary').textContent = view.summary;
    $('#start-next').textContent = view.startLabel;
    $('#start-next').disabled = view.startDisabled;
    $('#page-number').textContent = view.pageLabel;
    $('#prev-page').disabled = view.previousDisabled;
    $('#next-page').disabled = view.nextDisabled;
    renderRows(view.rows);
    return view.page;
  }

  function renderArtifact(task?: StoredOrchestratorTask | null) {
    const view = orchestratorArtifact(task?.artifacts, $('#artifact-select').value);
    $('#artifact-output').value = view.output;
    $('#copy-artifact').disabled = view.copyDisabled;
  }

  function renderTask(
    task: StoredOrchestratorTask | null | undefined,
    previous: StoredOrchestratorTask | null | undefined,
    autoRunning: boolean,
  ) {
    $('#task-detail').hidden = !task;
    if (!task) {
      resetUiFieldErrors($('#task-detail'));
      return;
    }
    const view = orchestratorTaskDetail(task, previous, autoRunning);
    $('#task-detail').dataset.state = view.state;
    renderHeader({
      heading: view.heading,
      status: view.status,
      reason: view.reason,
      prompt: view.prompt,
      metrics: view.metrics,
      revision: view.revision,
      releasePlanHidden: view.releasePlanHidden,
      releasePlan: view.releasePlan,
      workflow: view.workflow,
    });
    $('#preflight-panel').hidden = view.preflightHidden;
    $('#auto-panel').hidden = view.autoHidden;
    $('#auto-run').disabled = view.autoRunDisabled;
    $('#auto-stop').hidden = view.autoStopHidden;
    $('#auto-recover').hidden = view.autoRecoverHidden;
    $('#auto-hint').textContent = view.autoHint;
    $('#handoff-form').hidden = view.handoffHidden;
    $('#rotation-form').hidden = view.rotationHidden;
    $('#verification-form').hidden = view.verificationHidden;
    $('#verification-attempts').hidden = view.attemptsHidden;
    $('#verification-attempts').textContent = view.attempts;
    $('#verification-last-error').textContent = view.lastError;
    const recovery = $('#recovery-action');
    recovery.replaceChildren();
    for (const option of view.recovery) recovery.append(selectOption(option.value, option.label));
    $('#recovery-panel').hidden = !view.recovery.length;
    $('#release-evidence-field').hidden = view.releaseEvidenceHidden;
    $('#release-evidence').required = view.releaseEvidenceRequired;
    $('#verify-release').textContent = view.verifyLabel;
    $('#prepared-prompt').value = view.preparedPrompt;
    if (view.changed) {
      resetUiFieldErrors($('#task-detail'));
      $('#handoff-result').value = '';
      $('#replacement-chat').value = '';
      $('#rotation-chats').replaceChildren();
      $('#rotation-hint').textContent = '';
      $('#rotation-membership').checked = false;
      $('#release-evidence').value = '';
      $('#recovery-reason').value = '';
      $('#recovery-confirm').checked = false;
    }
    $('#cancel-task').hidden = view.cancelHidden;
    $('#delete-task').hidden = view.deleteHidden;
    $('#verification-report').hidden = view.reportHidden;
    $('#verification-report').textContent = view.report;
    const select = $('#artifact-select');
    const artifacts = orchestratorArtifactList(task.artifacts, select.value, view.changed);
    $('#artifacts').hidden = artifacts.hidden;
    renderArtifactOptions(select, artifacts.options);
    select.value = artifacts.value;
    renderArtifact(task);
  }

  return { renderList, renderTask, renderArtifact };
}
