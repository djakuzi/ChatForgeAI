import { DEFAULTS, renderSmartTemplate } from '../../settings/settings';
import type { SmartSettings, SmartStatus } from '../runtime/type';

// The same renderer supplies the outgoing message and the settings preview.
export function smartTaskStartPrompt(guidance = '', settings: SmartSettings = {}) {
  return [
    renderSmartTemplate(settings.smartStartTemplate ?? DEFAULTS.smartStartTemplate, settings),
    guidance.trim() ? 'Дополнительные инструкции: ' + guidance.trim() : '',
    'Не используй статус внутри примеров, цитат или блоков кода.',
    'Не считай эту инструкцию разрешением на действия за пределами моей задачи, платежи или обход ограничений.',
    'Не объявляй задачу завершённой, если остались невыполненные требования или обязательные проверки.',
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
