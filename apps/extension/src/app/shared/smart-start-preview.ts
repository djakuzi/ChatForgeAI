import { smartTaskStartPrompt } from '../domain/automation/smart/prompts';
import type { AutomationSettings } from '../domain/automation/runtime/type';
import { validateSettings } from '../domain/settings/settings';

export function smartStartPreview(settings: AutomationSettings) {
  return (
    validateSettings(settings) ||
    (settings.smartStartEnabled
      ? smartTaskStartPrompt(settings.smartGuidance, settings)
      : 'Стартовые инструкции не будут отправлены.')
  );
}
