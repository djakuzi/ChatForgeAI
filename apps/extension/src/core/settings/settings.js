'use strict';
var SMART_TASK_MARKER_FIELDS = Object.freeze({
  TASK_CONTINUE: 'smartContinueMarker',
  TASK_COMPLETED: 'smartCompletedMarker',
  TASK_WAITING: 'smartWaitingMarker',
  TASK_CONFIRMATION: 'smartConfirmationMarker',
  TASK_NEEDS_INPUT: 'smartInputMarker',
  TASK_ERROR: 'smartErrorMarker',
  TASK_BLOCKED: 'smartBlockedMarker',
});
function smartMarker(status, settings = {}) {
  return settings[SMART_TASK_MARKER_FIELDS[status]] ?? status;
}
var DEFAULTS = Object.freeze({
  smartContinueMarker: 'TASK_CONTINUE',
  smartCompletedMarker: 'TASK_COMPLETED',
  smartWaitingMarker: 'TASK_WAITING',
  smartConfirmationMarker: 'TASK_CONFIRMATION',
  smartInputMarker: 'TASK_NEEDS_INPUT',
  smartErrorMarker: 'TASK_ERROR',
  smartBlockedMarker: 'TASK_BLOCKED',
  automationMode: 'classic',
  smartGuidance: '',
  smartWaitInitial: 15,
  smartWaitMax: 120,
  smartWaitChecks: 5,
  smartWaitMinutes: 10,
  smartErrorRetries: 2,
  smartClarifications: 1,
  message: 'Дальше',
  delay: 3000,
  stopWord: 'TASK_COMPLETED',
  maxIterations: 20,
  debug: true,
  caseSensitive: true,
  matchMode: 'contains',
  uiTimeout: 12000,
  logLimit: 150,
  theme: 'system',
});
function validateSettings(input) {
  const s = { ...DEFAULTS, ...input };
  if (!['classic', 'smart'].includes(s.automationMode)) return 'Некорректный режим автоматизации';
  if (typeof s.smartGuidance !== 'string' || s.smartGuidance.length > 4000)
    return 'Дополнительные инструкции Smart Task: не более 4000 символов';
  const ids = Object.keys(SMART_TASK_MARKER_FIELDS);
  const markerValues = ids.map((id) => smartMarker(id, s));
  if (
    markerValues.some(
      (value, index) =>
        typeof value !== 'string' ||
        !/^\p{L}[\p{L}\p{N}_-]{0,63}$/u.test(value) ||
        (Object.hasOwn(SMART_TASK_MARKER_FIELDS, value) && value !== ids[index]),
    ) ||
    new Set(markerValues).size !== markerValues.length
  )
    return 'Маркеры Smart Task: уникальные слова до 64 символов, без пробелов и чужих стандартных статусов';
  const ranges = {
    smartWaitInitial: [5, 600],
    smartWaitMax: [5, 600],
    smartWaitChecks: [1, 20],
    smartWaitMinutes: [1, 60],
    smartErrorRetries: [0, 5],
    smartClarifications: [0, 3],
  };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (!Number.isInteger(s[key]) || s[key] < min || s[key] > max)
      return 'Некорректные лимиты Smart Task';
  }
  if (s.smartWaitInitial > s.smartWaitMax)
    return 'Начальный интервал не может превышать максимальный';
  if (
    typeof s.message !== 'string' ||
    !s.message.trim() ||
    /[\r\n]/.test(s.message) ||
    s.message.length > 2000
  )
    return 'Сообщение должно содержать от 1 до 2000 символов в одной строке';
  if (
    typeof s.stopWord !== 'string' ||
    !s.stopWord.trim() ||
    /[\r\n]/.test(s.stopWord) ||
    s.stopWord.length > 200
  )
    return 'Стоп-слово должно содержать от 1 до 200 символов в одной строке';
  if (!Number.isInteger(s.delay) || s.delay < 0 || s.delay > 3600000)
    return 'Задержка должна быть от 0 до 3600 секунд';
  if (!Number.isSafeInteger(s.maxIterations) || s.maxIterations < 1 || s.maxIterations > 10000)
    return 'Лимит отправок должен быть от 1 до 10000';
  if (!Number.isInteger(s.uiTimeout) || s.uiTimeout < 3000 || s.uiTimeout > 120000)
    return 'Тайм-аут должен быть от 3 до 120 секунд';
  if (!Number.isInteger(s.logLimit) || s.logLimit < 20 || s.logLimit > 1000)
    return 'Размер журнала должен быть от 20 до 1000 записей';
  if (
    !['contains', 'equals'].includes(s.matchMode) ||
    !['light', 'dark', 'system'].includes(s.theme) ||
    ['debug', 'caseSensitive'].some((k) => typeof s[k] !== 'boolean')
  )
    return 'Некорректные настройки';
  return null;
}
function matchesStop(text, settings) {
  // Trim only the tail, then extract the last nonempty line without allocating every line.
  const tail = text.trimEnd();
  let line = tail.slice(tail.lastIndexOf('\n') + 1).trim();
  let word = settings.stopWord;
  if (!settings.caseSensitive) {
    line = line.toLocaleLowerCase();
    word = word.toLocaleLowerCase();
  }
  return settings.matchMode === 'equals' ? line === word : line.includes(word);
}
