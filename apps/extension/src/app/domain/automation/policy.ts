import { matchesStop } from '../settings/settings';
import type { AutomationSettings } from './runtime/type';

// Stop marker wins over the iteration limit so the UI can report completion.
export function continuationStopReason(
  response: string,
  settings: AutomationSettings,
  iterations: number,
): string | null {
  if (matchesStop(response, settings))
    return `Найдено стоп-слово «${settings.stopWord}» в последней строке.`;
  if (iterations >= settings.maxIterations) return 'Достигнут лимит автоматических отправок.';
  return null;
}
