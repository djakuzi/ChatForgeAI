'use strict';
var DEFAULTS = Object.freeze({
  automationMode: 'classic',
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
