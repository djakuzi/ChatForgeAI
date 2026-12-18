import { smartStartPreview } from '../../shared/smart-start-preview';
import type { AutomationSettings } from '../../domain/automation/runtime/type';
import {
  DEFAULTS,
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_TEMPLATE_FIELDS,
} from '../../domain/settings/settings';

type OptionsField = { value: string; checked: boolean };
type OptionsFieldName = Exclude<keyof AutomationSettings, 'smartDisabledMarkers'>;
export type OptionsFields = Record<OptionsFieldName, OptionsField>;

// Keep raw field values until domain validation; never silently replace invalid input.
export function optionsFieldValues(settings: Readonly<AutomationSettings>) {
  return Object.entries(settings).flatMap<[string, string | boolean]>(([key, value]) => {
    if (key === 'smartDisabledMarkers') return [];
    if (key === 'theme') {
      const theme =
        value === 'light' || value === 'dark' || value === 'system' ? value : DEFAULTS.theme;
      return [[key, theme]];
    }
    return [
      [
        key,
        typeof value === 'boolean'
          ? value
          : String(['delay', 'uiTimeout'].includes(key) ? (value as number) / 1000 : value),
      ],
    ];
  });
}

export function readOptionsSettings(
  fields: OptionsFields,
  preservedDisabledMarkers: AutomationSettings['smartDisabledMarkers'],
): AutomationSettings {
  return {
    smartDisabledMarkers: preservedDisabledMarkers,
    smartConfirmationReaction: fields.smartConfirmationReaction
      .value as AutomationSettings['smartConfirmationReaction'],
    smartInputReaction: fields.smartInputReaction.value as AutomationSettings['smartInputReaction'],
    automationMode: fields.automationMode.value as AutomationSettings['automationMode'],
    smartGuidance: fields.smartGuidance.value,
    smartStartEnabled: fields.smartStartEnabled.checked,
    ...Object.fromEntries(
      ([...SMART_TASK_TEMPLATE_FIELDS, 'smartStrategy', 'smartMissingStatus'] as const).map(
        (key) => [key, fields[key].value],
      ),
    ),
    ...Object.fromEntries(
      Object.values(SMART_TASK_MARKER_FIELDS).map((key) => [key, fields[key].value]),
    ),
    smartWaitInitial: Number(fields.smartWaitInitial.value),
    smartWaitMax: Number(fields.smartWaitMax.value),
    smartWaitChecks: Number(fields.smartWaitChecks.value),
    smartWaitMinutes: Number(fields.smartWaitMinutes.value),
    smartErrorRetries: Number(fields.smartErrorRetries.value),
    smartRecoveryEnabled: fields.smartRecoveryEnabled.checked,
    smartRecoveryChecks: Number(fields.smartRecoveryChecks.value),
    smartRecoveryDelay: Number(fields.smartRecoveryDelay.value),
    smartRecoveryBackoff: fields.smartRecoveryBackoff.checked,
    smartClarifications: Number(fields.smartClarifications.value),
    message: fields.message.value,
    delay: Math.round(Number(fields.delay.value) * 1000),
    stopWord: fields.stopWord.value,
    maxIterations: Number(fields.maxIterations.value),
    maxRunMinutes: Number(fields.maxRunMinutes.value),
    clearDraftBeforeSend: fields.clearDraftBeforeSend.checked,
    contextRecoveryEnabled: fields.contextRecoveryEnabled.checked,
    automationRecoveryEnabled: fields.automationRecoveryEnabled.checked,
    contextRecoveryChecks: Number(fields.contextRecoveryChecks.value),
    automationRecoveryChecks: Number(fields.automationRecoveryChecks.value),
    debug: fields.debug.checked,
    caseSensitive: fields.caseSensitive.checked,
    matchMode: fields.matchMode.value as AutomationSettings['matchMode'],
    uiTimeout: Number(fields.uiTimeout.value) * 1000,
    logLimit: Number(fields.logLimit.value),
    theme: fields.theme.value,
  } as AutomationSettings;
}

export function optionsSmartPreview(settings: AutomationSettings) {
  return smartStartPreview(settings);
}
