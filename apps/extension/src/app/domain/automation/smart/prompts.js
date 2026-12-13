'use strict';

// The same renderer supplies the outgoing message and the settings preview.
/**
 * @param {string} [guidance]
 * @param {import('../runtime/type').SmartSettings} [settings]
 */
function smartTaskStartPrompt(guidance = '', settings = {}) {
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

/**
 * @param {import('../runtime/type').SmartStatus} status
 * @param {import('../runtime/type').SmartSettings} [settings]
 * @returns {string | null}
 */
function smartTaskContinuationPrompt(status, settings = {}) {
  const s = { ...DEFAULTS, ...settings };
  if (status === 'TASK_CONTINUE' && s.smartStrategy === 'minimal') return s.message;
  const fields = /** @type {const} */ ({
    TASK_CONTINUE: 'smartContinuePrompt',
    TASK_WAITING: 'smartWaitPrompt',
    TASK_ERROR: 'smartErrorPrompt',
    null: 'smartClarifyPrompt',
  });
  const key = fields[/** @type {keyof typeof fields} */ (String(status))];
  return key ? renderSmartTemplate(s[key], s) : null;
}
