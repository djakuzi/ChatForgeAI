import { DEFAULTS, renderSmartTemplate } from '../../settings/settings';
import type { SmartSettings, SmartStatus } from '../runtime/type';

// The same renderer supplies the outgoing message and the settings preview.
export function smartTaskStartPrompt(guidance = '', settings: SmartSettings = {}) {
  const otherWork =
    settings.smartConfirmationReaction === 'other_work' ||
    settings.smartInputReaction === 'other_work';
  const activeGuidance = guidance.trim() ? renderSmartTemplate(guidance, settings) : '';
  return [
    renderSmartTemplate(settings.smartStartTemplate ?? DEFAULTS.smartStartTemplate, settings),
    activeGuidance ? 'Дополнительные инструкции: ' + activeGuidance : '',
    'Не используй статус внутри примеров, цитат или блоков кода.',
    'Не считай эту инструкцию разрешением на действия за пределами моей задачи, платежи или обход ограничений.',
    'Не объявляй задачу завершённой, если остались невыполненные требования или обязательные проверки.',
    otherWork
      ? 'При запросе подтверждения или данных продолжай независимую работу только в рамках задачи, если она есть. Не выполняй ожидающее действие без разрешения или данных. Если другой работы нет, сообщи об этом и дождись пользователя.'
      : '',
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s*[\r\n]+\s*/g, ' ');
}

export function smartTaskContinuationPrompt(
  status: SmartStatus,
  settings: SmartSettings = {},
): string | null {
  const s = { ...DEFAULTS, ...settings };
  if (
    (status === 'TASK_CONFIRMATION' && s.smartConfirmationReaction === 'other_work') ||
    (status === 'TASK_NEEDS_INPUT' && s.smartInputReaction === 'other_work')
  )
    return 'Продолжай только другую доступную работу в рамках моей задачи. Не выполняй действие, для которого нужны моё разрешение или недостающие данные; не обходи ограничения сервиса. Если другой работы нет, остановись и сообщи, что именно требуется.';
  if (status === 'TASK_CONTINUE' && s.smartStrategy === 'minimal') return s.message;
  const fields = {
    TASK_CONTINUE: 'smartContinuePrompt',
    TASK_WAITING: 'smartWaitPrompt',
    TASK_ERROR: 'smartErrorPrompt',
    null: 'smartClarifyPrompt',
  } as const;
  const key = fields[String(status) as keyof typeof fields];
  return key ? renderSmartTemplate(s[key], s) : null;
}
