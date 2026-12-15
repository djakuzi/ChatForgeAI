import type { DiagnosticCheck } from '../../../core/integrations/chatgpt/type';
import type { AutomationSettings } from '../../domain/automation/runtime/type';
import { popupChecks } from './diagnostics-presenter';
import { popupLogRow, popupLogText, popupVisibleLogs } from './journal-presenter';
import { popupParameters } from './parameters-presenter';
import { popupRunStatus } from './status-presenter';
import type { PopupLog, PopupStatus } from './view.type';

export type { PopupStatus } from './view.type';

type PopupElements = {
  '#progress': HTMLProgressElement;
  '#run-mode': HTMLSelectElement;
  '#review-ack': HTMLInputElement;
} & Record<
  | '#start'
  | '#restore'
  | '#edit-settings'
  | '#review-confirm'
  | '#pause'
  | '#stop'
  | '#copy-log'
  | '#clear',
  HTMLButtonElement
>;

export function createPopupView(
  renderParameterProjection?: (parameters: ReturnType<typeof popupParameters>) => void,
  renderLists?: {
    checks: (rows: ReturnType<typeof popupChecks>['rows']) => void;
    logs: (rows: ReturnType<typeof popupLogRow>[], count: number) => void;
    status?: (state: Partial<ReturnType<typeof popupRunStatus>>) => void;
  },
) {
  const $ = <K extends string>(selector: K) =>
    document.querySelector<HTMLElement>(selector) as K extends keyof PopupElements
      ? PopupElements[K]
      : HTMLElement;
  let checksKey: string | null = null;
  let logsKey: string | null = null;
  let lastLogStamp: string | null = null;
  let visibleLogs: PopupLog[] = [];
  let currentLogs: PopupLog[] = [];
  let totalLogs = 0;
  let filter = 'all';

  function setText(selector: string, value: string | null) {
    const node = $(selector);
    if (node.textContent !== value) node.textContent = value;
  }

  function renderStatus(
    status: PopupStatus,
    busy: boolean,
    settings: AutomationSettings,
    problem?: DiagnosticCheck,
  ) {
    const state = popupRunStatus(status, busy, settings, problem);
    if (renderLists?.status) renderLists.status(state);
    else {
      $('#run-time').hidden = state.timeHidden;
      setText('#run-time', state.time);
      setText('#phase', state.heading);
      setText('#reason', state.description);
      $('#status-icon').dataset.tone = state.tone;
      $('#route').textContent = state.route;
      $('#count').textContent = state.count;
      $('#progress').hidden = state.progressHidden;
      $('#progress').max = state.progressMax;
      $('#progress').value = state.progressValue;
      $('#start').hidden = state.startHidden;
      $('#restore').hidden = state.restoreHidden;
      $('#restore').disabled = state.restoreDisabled;
      $('#start').disabled = state.startDisabled;
      $('#run-mode').value = state.runMode;
      $('#run-mode').disabled = state.runModeDisabled;
      setText('#run-mode-label', state.runModeLabel);
      $('#review-attempt').hidden = state.reviewHidden;
      $('#pause').hidden = state.pauseHidden;
      $('#pause').disabled = state.pauseDisabled;
      $('#pause').textContent = state.pauseLabel;
      $('#stop').hidden = state.stopHidden;
      $('#stop').disabled = state.stopDisabled;
      setText('#confidence', state.confidence);
    }
    $('#edit-settings').disabled = state.editDisabled;
    setText('#edit-settings', state.editLabel);
    setText('#settings-source', state.settingsSource);
    $('#review-ack').disabled = state.reviewDisabled;
    $('#review-confirm').disabled = state.reviewDisabled || !$('#review-ack').checked;
    if (state.reviewHidden) {
      $('#review-ack').checked = false;
      setText('#review-result', '');
    }
  }

  function renderParameters(status: PopupStatus, settings: AutomationSettings) {
    const parameters = popupParameters(status, settings);
    if (renderParameterProjection) {
      renderParameterProjection(parameters);
      return;
    }
    setText('#param-message-label', 'Сообщение');
    setText('#param-stop-label', parameters.stopLabel);
    $('#param-message').textContent = parameters.message;
    $('#param-message').title = parameters.message as string;
    $('#param-delay').textContent = parameters.delay;
    $('#param-stop').textContent = parameters.stop;
    $('#param-stop').title = parameters.stop;
    $('#param-limit').textContent = parameters.limit;
    $('#time-limit-field').hidden = parameters.timeHidden;
    setText('#param-time-limit', parameters.timeLimit);
  }

  function renderChecks(checks: DiagnosticCheck[]) {
    const projection = popupChecks(checks);
    const summary = $('#checks-summary');
    setText('#checks-summary', projection.summary);
    summary.dataset.tone = projection.tone;
    const key = JSON.stringify(checks);
    if (key === checksKey) return;
    checksKey = key;
    if (renderLists) {
      renderLists.checks(projection.rows);
      return;
    }
    const list = $('#checks');
    list.replaceChildren();
    for (const check of projection.rows) {
      const li = document.createElement('li');
      li.dataset.state = check.state;
      const row = document.createElement('div');
      row.className = 'check-row';
      const icon = document.createElement('span');
      icon.className = check.icon;
      icon.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.className = 'check-label';
      label.textContent = check.label;
      const state = document.createElement('span');
      state.className = 'check-state';
      state.textContent = check.labelState;
      row.append(icon, label, state);
      li.append(row);
      if (check.state !== 'ok') {
        const detail = document.createElement('p');
        detail.className = 'check-detail';
        detail.textContent = check.detail;
        li.append(detail);
      } else {
        row.title = check.detail;
      }
      list.append(li);
    }
    if (!checks.length) {
      const li = document.createElement('li');
      li.textContent = 'Проверки пока недоступны.';
      list.append(li);
    }
  }

  function renderLogs(logs: PopupLog[], count = logs.length) {
    currentLogs = logs.slice(-40);
    totalLogs = count;
    const key = JSON.stringify([currentLogs, totalLogs, filter]);
    if (key === logsKey) return;
    logsKey = key;
    visibleLogs = popupVisibleLogs(currentLogs, filter);
    setText('#log-count', String(totalLogs));
    $('#copy-log').disabled = !visibleLogs.length;
    $('#clear').disabled = !totalLogs;
    if (renderLists) {
      renderLists.logs(visibleLogs.map(popupLogRow), totalLogs);
      return;
    }
    const log = $('#log');
    log.replaceChildren();
    for (const entry of visibleLogs) {
      const li = document.createElement('li');
      const time = document.createElement('time');
      const icon = document.createElement('span');
      const message = document.createElement('span');
      const row = popupLogRow(entry);
      time.textContent = row.time;
      icon.className = row.icon;
      icon.setAttribute('aria-hidden', 'true');
      message.textContent = row.message;
      message.title = row.title;
      li.append(time, icon, message);
      log.append(li);
    }
    if (!visibleLogs.length) {
      const li = document.createElement('li');
      li.className = 'log-empty';
      const title = document.createElement('strong');
      title.textContent = totalLogs ? 'Нет совпадений' : 'Журнал пуст';
      const help = document.createElement('span');
      help.textContent = totalLogs ? 'Выберите другой фильтр.' : 'События появятся после запуска.';
      li.append(title, help);
      log.append(li);
    }
  }

  function setFilter(value: string) {
    filter = value;
    renderLogs(currentLogs, totalLogs);
  }
  function copyText() {
    return popupLogText(visibleLogs);
  }
  function render(status: PopupStatus, busy: boolean, settings: AutomationSettings) {
    const problem = status.checks.find((check) => check.state === 'bad');
    renderStatus(status, busy, settings, problem);
    renderParameters(status, settings);
    renderChecks(status.checks);
    const stamp = Number.isInteger(status.logRevision)
      ? status.instanceId + ':' + status.logRevision
      : null;
    if (stamp === null || stamp !== lastLogStamp) {
      renderLogs(status.logs || [], status.logCount ?? status.logs?.length ?? 0);
      lastLogStamp = stamp;
    }
    $('#clear').disabled = busy || !totalLogs;
  }

  function fail(message: string) {
    if (renderLists?.status) {
      renderLists.status({
        heading: 'Не удалось подключиться',
        description: message,
        tone: 'warning',
        startHidden: false,
        restoreHidden: true,
        startDisabled: true,
        runModeDisabled: true,
        reviewHidden: true,
        pauseHidden: true,
        stopHidden: true,
        confidence: '',
        progressHidden: true,
        count: '',
        timeHidden: true,
        time: '',
      });
    } else {
      $('#phase').textContent = 'Не удалось подключиться';
      $('#reason').textContent = message;
      $('#status-icon').dataset.tone = 'warning';
      $('#start').hidden = false;
      $('#restore').hidden = true;
      $('#start').disabled = true;
      $('#run-mode').disabled = true;
      $('#review-attempt').hidden = true;
      $('#pause').hidden = true;
      $('#stop').hidden = true;
      $('#confidence').textContent = '';
      $('#progress').hidden = true;
      setText('#count', '');
      $('#run-time').hidden = true;
      setText('#run-time', '');
    }
    $('#edit-settings').disabled = true;
    $('#review-ack').checked = false;
    renderChecks([]);
    lastLogStamp = null;
    renderLogs([], 0);
  }
  return { render, fail, setFilter, copyText };
}
