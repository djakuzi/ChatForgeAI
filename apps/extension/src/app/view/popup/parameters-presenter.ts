import { smartTaskContinuationPrompt } from '../../domain/automation/smart/prompts';
import type { AutomationSettings } from '../../domain/automation/runtime/type';
import type { PopupSettings, PopupStatus } from './view.type';

export function popupParameters(status: PopupStatus, settings: AutomationSettings) {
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
  return {
    message,
    stop,
    stopLabel: smart ? 'Маркер завершения' : 'Стоп-слово',
    delay: `${shown.delay / 1000} сек.`,
    limit: `${shown.maxIterations} отправок`,
    timeHidden: !shown.maxRunMinutes,
    timeLimit: shown.maxRunMinutes ? shown.maxRunMinutes + ' мин.' : 'Без ограничения',
  };
}
