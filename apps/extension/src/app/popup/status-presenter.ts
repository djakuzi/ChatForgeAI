import type { DiagnosticCheck } from '../../core/integrations/chatgpt/type';
import type { AutomationSettings } from '../domain/automation/runtime/type';
import { runDuration, runStateLabel, validateSettings } from '../domain/settings/settings';
import type { PopupStatus } from './view.type';

export function popupRunStatus(
  status: PopupStatus,
  busy: boolean,
  settings: AutomationSettings,
  problem?: DiagnosticCheck,
  now = Date.now(),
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
    const seconds = Math.max(0, Math.ceil((recovery.dueAt - now) / 1000));
    description = `${recovery.reason}. Проверка ${recovery.check} из ${recovery.limit} через ${seconds} сек.`;
    tone = 'warning';
  } else if (active && status.smartWaiting) {
    heading = 'Ожидание события';
    const wait = status.smartWaiting;
    const seconds = Math.max(0, Math.ceil((wait.dueAt - now) / 1000));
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
              ? `Следующая отправка через ${Math.max(0, Math.ceil(((status.nextActionAt as number) - now) / 1000))} сек.`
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

  const duration = runDuration(status, now);
  let confidence = '';
  if (status.attemptUncertain)
    confidence = active
      ? 'Ожидаем подтверждение отправки.'
      : 'Отправка не подтверждена. Проверьте чат.';
  else if (status.verified) confidence = 'Отправка подтверждена интерфейсом.';

  return {
    heading,
    description,
    tone,
    timeHidden: !duration,
    time: duration
      ? 'Время: ' +
        duration +
        (active && status.deadlineAt
          ? ' · осталось ' + runDuration({ startedAt: now, endedAt: status.deadlineAt }, now)
          : '')
      : '',
    route: status.route && /\/c\/[^/]+\/?$/.test(status.route) ? 'Текущий чат' : 'Новый чат',
    count:
      active || status.iterations ? `${status.iterations} / ${status.maxIterations} отправок` : '',
    progressHidden: !active && !status.iterations,
    progressMax: status.maxIterations,
    progressValue: status.iterations,
    startHidden: active,
    restoreHidden: active || !status.canRestore,
    restoreDisabled: busy || Boolean(problem) || Boolean(status.editing),
    startDisabled:
      busy ||
      Boolean(status.editing) ||
      Boolean(settingsError) ||
      Boolean(problem) ||
      Boolean(status.smartReview && settings.automationMode === 'smart'),
    runMode: (active ? status.settings?.automationMode : settings.automationMode) || 'classic',
    runModeDisabled: busy || active || Boolean(status.editing),
    runModeLabel: active ? 'Активный режим' : 'Режим запуска',
    editDisabled: busy || active,
    editLabel: status.editing ? 'Закрыть' : 'Изменить',
    settingsSource: status.settingsSource || (active ? 'Активный запуск' : 'Общие'),
    reviewHidden: !status.smartReview,
    reviewDisabled: busy,
    pauseHidden: !active,
    pauseDisabled:
      busy ||
      !['running', 'paused'].includes(status.mode) ||
      Boolean(status.smartHold && !status.canResume),
    pauseLabel: paused ? 'Продолжить' : 'Пауза',
    stopHidden: !active,
    stopDisabled: busy,
    confidence,
  };
}
