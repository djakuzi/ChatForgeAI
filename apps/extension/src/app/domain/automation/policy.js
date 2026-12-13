'use strict';

// Stop marker wins over the iteration limit so the UI can report completion.
/**
 * @param {string} response
 * @param {import('./runtime/type').AutomationSettings} settings
 * @param {number} iterations
 */
function continuationStopReason(response, settings, iterations) {
  if (matchesStop(response, settings))
    return `Найдено стоп-слово «${settings.stopWord}» в последней строке.`;
  if (iterations >= settings.maxIterations) return 'Достигнут лимит автоматических отправок.';
  return null;
}
