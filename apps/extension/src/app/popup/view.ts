import type { DiagnosticCheck } from '../../core/integrations/chatgpt/type';
import { smartTaskContinuationPrompt } from '../domain/automation/smart/prompts';
import type { PublicControllerStatus } from '../domain/automation/runtime/controller-status.type';
import type { LogEntry } from '../domain/automation/runtime/log.type';
import type { AutomationSettings } from '../domain/automation/runtime/type';
import { runDuration, runStateLabel, validateSettings } from '../domain/settings/settings';

type PopupSettings = AutomationSettings & { smartContinuation?: string | null };
type PopupLog = Omit<LogEntry, 'level'> & { level?: LogEntry['level'] };
type RequiredStatusFields = 'mode' | 'reason' | 'checks' | 'iterations' | 'maxIterations';
export type PopupStatus = Pick<PublicControllerStatus, RequiredStatusFields> &
  Partial<Omit<PublicControllerStatus, RequiredStatusFields | 'settings' | 'logs' | 'rejected'>> & {
    settings?: Partial<PopupSettings>;
    logs?: PopupLog[];
    canRestore?: boolean;
    editing?: boolean;
    settingsSource?: string;
    smartReview?: boolean;
  };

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

export function createPopupView() {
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
    const active = status.mode !== 'stopped';
    const settingsError = active ? null : validateSettings(settings);
    const paused = status.mode === 'paused';
    const initial = !status.reason || status.reason === 'Запуск ещё не выполнялся';
    const smartCompleted = status.reason?.startsWith('Smart Task: задача завершена (');
    const completed = status.stateCode
      ? status.stateCode === 'completed'
      : smartCompleted || status.reason?.startsWith('Найдено стоп-слово');
    let heading = runStateLabel(status) as string;
    let description: string | null = status.reason || '';
    let tone = 'idle';

    if (!active && status.smartReview) {
      heading = 'Проверьте отправку';
      description = 'Предыдущая попытка не подтверждена. Автономный запуск заблокирован.';
      tone = 'warning';
    } else if (paused) {
      heading = status.smartHold ? 'Требуется внимание' : 'Пауза';
      description =
        status.smartHold || status.restored
          ? status.reason
          : 'Отправка приостановлена. Продолжите, когда будете готовы.';
      tone = 'paused';
    } else if (active && status.technicalRecovery) {
      heading = 'Восстановление';
      const recovery = status.technicalRecovery;
      const seconds = Math.max(0, Math.ceil((recovery.dueAt - Date.now()) / 1000));
      description = `${recovery.reason}. Проверка ${recovery.check} из ${recovery.limit} через ${seconds} сек.`;
      tone = 'warning';
    } else if (active && status.smartWaiting) {
      heading = 'Ожидание события';
      const wait = status.smartWaiting;
      const seconds = Math.max(0, Math.ceil((wait.dueAt - Date.now()) / 1000));
      description = `Проверка ${wait.check} из ${wait.limit} через ${seconds} сек.`;
      tone = 'active';
    } else if (active) {
      tone = 'active';
      if (heading === 'Задержка перед продолжением') heading = 'Задержка';
      description =
        status.phase === 'Ожидание генерации'
          ? 'Ожидаем следующий ответ ChatGPT.'
          : status.phase === 'Генерация'
            ? 'Продолжим после завершения ответа.'
            : status.phase === 'Задержка перед продолжением'
              ? Number.isFinite(status.nextActionAt)
                ? `Следующая отправка через ${Math.max(0, Math.ceil(((status.nextActionAt as number) - Date.now()) / 1000))} сек.`
                : `После ответа ждём ${(status.settings?.delay ?? settings.delay) / 1000} сек. перед отправкой.`
              : status.stateCode === 'sending'
                ? 'Ожидаем подтверждение отправки.'
                : 'Проверяем состояние чата.';
    } else if (problem && (initial || status.reason?.startsWith('Проверка чата не пройдена'))) {
      heading = 'Требуется внимание';
      description = problem.detail;
      tone = 'warning';
    } else if (completed) {
      heading = 'Задача завершена';
      description = smartCompleted
        ? status.reason
        : 'В последней строке ответа найдено стоп-слово.';
      tone = 'success';
    } else if (settingsError) {
      heading = 'Проверьте параметры';
      description = settingsError;
      tone = 'warning';
    } else if (status.canRestore) {
      heading = 'Есть сохранённая сессия';
      description = 'Восстановите параметры и счётчики или запустите новую задачу.';
    } else if (initial) {
      heading = 'Готов к запуску';
      description =
        settings.automationMode === 'smart'
          ? settings.smartStartEnabled
            ? 'Запустите расширение — оно отправит инструкции после готового ответа.'
            : 'Продолжит согласованную задачу без стартовых инструкций.'
          : 'Запустите расширение — оно продолжит диалог после следующего ответа.';
    } else {
      heading = status.stateCode ? runStateLabel(status) : 'Остановлено';
      tone =
        problem || ['error', 'attention', 'limit'].includes(status.stateCode as string)
          ? 'warning'
          : 'idle';
    }

    const duration = runDuration(status);
    $('#run-time').hidden = !duration;
    setText(
      '#run-time',
      duration
        ? 'Время: ' +
            duration +
            (active && status.deadlineAt
              ? ' · осталось ' + runDuration({ startedAt: Date.now(), endedAt: status.deadlineAt })
              : '')
        : '',
    );
    setText('#phase', heading);
    setText('#reason', description);
    $('#status-icon').dataset.tone = tone;

    $('#route').textContent =
      status.route && /\/c\/[^/]+\/?$/.test(status.route) ? 'Текущий чат' : 'Новый чат';
    $('#count').textContent =
      active || status.iterations ? `${status.iterations} / ${status.maxIterations} отправок` : '';
    $('#progress').hidden = !active && !status.iterations;
    $('#progress').max = status.maxIterations;
    $('#progress').value = status.iterations;
    $('#start').hidden = active;
    $('#restore').hidden = active || !status.canRestore;
    $('#restore').disabled = busy || Boolean(problem) || Boolean(status.editing);
    $('#start').disabled =
      busy ||
      Boolean(status.editing) ||
      Boolean(settingsError) ||
      Boolean(problem) ||
      Boolean(status.smartReview && settings.automationMode === 'smart');
    $('#run-mode').value =
      (active ? status.settings?.automationMode : settings.automationMode) || 'classic';
    $('#run-mode').disabled = busy || active || Boolean(status.editing);
    setText('#run-mode-label', active ? 'Активный режим' : 'Режим запуска');
    $('#edit-settings').disabled = busy || active;
    setText('#edit-settings', status.editing ? 'Закрыть' : 'Изменить');
    setText('#settings-source', status.settingsSource || (active ? 'Активный запуск' : 'Общие'));
    $('#review-attempt').hidden = !status.smartReview;
    $('#review-ack').disabled = busy;
    $('#review-confirm').disabled = busy || !$('#review-ack').checked;
    if (!status.smartReview) {
      $('#review-ack').checked = false;
      setText('#review-result', '');
    }
    $('#pause').hidden = !active;
    $('#pause').disabled =
      busy ||
      !['running', 'paused'].includes(status.mode) ||
      Boolean(status.smartHold && !status.canResume);
    $('#pause').textContent = paused ? 'Продолжить' : 'Пауза';
    $('#stop').hidden = !active;
    $('#stop').disabled = busy;
    let confidence = '';
    if (status.attemptUncertain)
      confidence = active
        ? 'Ожидаем подтверждение отправки.'
        : 'Отправка не подтверждена. Проверьте чат.';
    else if (status.verified) confidence = 'Отправка подтверждена интерфейсом.';

    setText('#confidence', confidence);
  }

  function renderParameters(status: PopupStatus, settings: AutomationSettings) {
    const active = status.mode !== 'stopped';
    const shown: PopupSettings = active
      ? { ...settings, ...status.settings, maxIterations: status.maxIterations }
      : settings;
    const smart = shown.automationMode === 'smart';
    const message =
      smart && shown.smartStrategy === 'contextual'
        ? shown.smartContinuation || smartTaskContinuationPrompt('TASK_CONTINUE', shown)
        : shown.message;
    const stop = smart
      ? shown.smartDisabledMarkers?.includes('TASK_COMPLETED')
        ? 'Отключён'
        : shown.smartCompletedMarker
      : shown.stopWord;
    setText('#param-message-label', 'Сообщение');
    setText('#param-stop-label', smart ? 'Маркер завершения' : 'Стоп-слово');
    $('#param-message').textContent = message;
    $('#param-message').title = message as string;
    $('#param-delay').textContent = `${shown.delay / 1000} сек.`;
    $('#param-stop').textContent = stop;
    $('#param-stop').title = stop;
    $('#param-limit').textContent = `${shown.maxIterations} отправок`;
    $('#time-limit-field').hidden = !shown.maxRunMinutes;
    setText(
      '#param-time-limit',
      shown.maxRunMinutes ? shown.maxRunMinutes + ' мин.' : 'Без ограничения',
    );
  }

  function renderChecks(checks: DiagnosticCheck[]) {
    const bad = checks.filter((check) => check.state === 'bad').length;
    const ok = checks.filter((check) => check.state === 'ok').length;
    const summary = $('#checks-summary');
    setText(
      '#checks-summary',
      bad ? 'Проблем: ' + bad : checks.length ? ok + ' / ' + checks.length : 'Нет данных',
    );
    summary.dataset.tone = bad ? 'warning' : ok && ok === checks.length ? 'success' : 'neutral';
    const key = JSON.stringify(checks);
    if (key === checksKey) return;
    checksKey = key;
    const list = $('#checks');
    list.replaceChildren();
    for (const check of checks) {
      const li = document.createElement('li');
      li.dataset.state = check.state;
      const row = document.createElement('div');
      row.className = 'check-row';
      const icon = document.createElement('span');
      icon.className =
        'ui-icon check-' +
        check.state +
        ' icon-' +
        (check.state === 'ok' ? 'check' : check.state === 'bad' ? 'alert' : 'clock');
      icon.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.className = 'check-label';
      label.textContent = check.label;
      const state = document.createElement('span');
      state.className = 'check-state';
      state.textContent =
        check.state === 'ok' ? 'Готово' : check.state === 'bad' ? 'Проверьте' : 'Ожидание';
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

  function formatTime(time: number) {
    return new Date(time).toLocaleTimeString('ru-RU', { hour12: false });
  }
  function renderLogs(logs: PopupLog[], count = logs.length) {
    currentLogs = logs.slice(-40);
    totalLogs = count;
    const key = JSON.stringify([currentLogs, totalLogs, filter]);
    if (key === logsKey) return;
    logsKey = key;
    visibleLogs = currentLogs
      .filter((entry) => filter === 'all' || (entry.level || 'info') === filter)
      .reverse();
    setText('#log-count', String(totalLogs));
    $('#copy-log').disabled = !visibleLogs.length;
    $('#clear').disabled = !totalLogs;
    const log = $('#log');
    log.replaceChildren();
    for (const entry of visibleLogs) {
      const li = document.createElement('li');
      const time = document.createElement('time');
      const icon = document.createElement('span');
      const message = document.createElement('span');
      const level = ['warning', 'success', 'debug'].includes(entry.level as string)
        ? (entry.level as 'warning' | 'success' | 'debug')
        : 'info';
      time.textContent = formatTime(entry.time);
      icon.className =
        'ui-icon log-level-' +
        level +
        ' icon-' +
        (level === 'warning' ? 'alert' : level === 'success' ? 'check' : 'info');
      icon.setAttribute('aria-hidden', 'true');
      message.textContent = entry.message;
      message.title = {
        warning: 'Предупреждение',
        success: 'Успех',
        debug: 'Отладка',
        info: 'Информация',
      }[level];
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
    return visibleLogs
      .map(
        (entry) => formatTime(entry.time) + ' [' + (entry.level || 'info') + '] ' + entry.message,
      )
      .join('\n');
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
    $('#phase').textContent = 'Не удалось подключиться';
    $('#reason').textContent = message;
    $('#status-icon').dataset.tone = 'warning';
    $('#start').hidden = false;
    $('#restore').hidden = true;
    $('#start').disabled = true;
    $('#run-mode').disabled = true;
    $('#edit-settings').disabled = true;
    $('#review-attempt').hidden = true;
    $('#review-ack').checked = false;
    $('#pause').hidden = true;
    $('#stop').hidden = true;
    $('#confidence').textContent = '';
    $('#progress').hidden = true;
    setText('#count', '');
    $('#run-time').hidden = true;
    setText('#run-time', '');
    renderChecks([]);
    lastLogStamp = null;
    renderLogs([], 0);
  }
  return { render, fail, setFilter, copyText };
}
