import { smartStartPreview } from '../../shared/smart-start-preview';
import { automationSettings } from '../../domain/sessions/model';
import {
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_TEMPLATE_FIELDS,
  validateSettings,
} from '../../domain/settings/settings';
import type { AutomationSettings } from '../../domain/automation/runtime/type';

export const dashboardSmartFields = [
  ...Object.values(SMART_TASK_MARKER_FIELDS),
  ...SMART_TASK_TEMPLATE_FIELDS,
  'smartStrategy',
  'smartMissingStatus',
] as const;

export type DashboardEditorDraft = {
  automationMode: string;
  smartGuidance: string;
  message: string;
  stopWord: string;
  matchMode: string;
  smartWaitInitial: string;
  smartWaitMax: string;
  smartWaitChecks: string;
  smartWaitMinutes: string;
  smartErrorRetries: string;
  smartRecoveryChecks: string;
  smartRecoveryDelay: string;
  smartClarifications: string;
  delay: string;
  maxIterations: string;
  maxRunMinutes: string;
  clearDraftBeforeSend: boolean;
  contextRecoveryEnabled: boolean;
  automationRecoveryEnabled?: boolean;
  contextRecoveryChecks: string;
  automationRecoveryChecks?: string;
  smartStartEnabled: boolean;
  smartRecoveryEnabled: boolean;
  smartRecoveryBackoff: boolean;
  caseSensitive: boolean;
  smartFields: Record<string, string>;
  smartDisabledMarkers: AutomationSettings['smartDisabledMarkers'];
  smartConfirmationReaction: AutomationSettings['smartConfirmationReaction'];
  smartInputReaction: AutomationSettings['smartInputReaction'];
};

export function dashboardEditorDraft(
  global: Partial<AutomationSettings>,
  overrides: AutomationSettings,
): DashboardEditorDraft {
  const settings = automationSettings(global, overrides);
  return {
    automationMode: settings.automationMode,
    smartGuidance: settings.smartGuidance,
    message: settings.message,
    stopWord: settings.stopWord,
    matchMode: settings.matchMode,
    smartWaitInitial: String(settings.smartWaitInitial),
    smartWaitMax: String(settings.smartWaitMax),
    smartWaitChecks: String(settings.smartWaitChecks),
    smartWaitMinutes: String(settings.smartWaitMinutes),
    smartErrorRetries: String(settings.smartErrorRetries),
    smartRecoveryChecks: String(settings.smartRecoveryChecks),
    smartRecoveryDelay: String(settings.smartRecoveryDelay),
    smartClarifications: String(settings.smartClarifications),
    delay: String(settings.delay / 1000),
    maxIterations: String(settings.maxIterations),
    maxRunMinutes: String(settings.maxRunMinutes),
    clearDraftBeforeSend: settings.clearDraftBeforeSend,
    contextRecoveryEnabled: settings.contextRecoveryEnabled,
    automationRecoveryEnabled: settings.automationRecoveryEnabled !== false,
    contextRecoveryChecks: String(settings.contextRecoveryChecks),
    automationRecoveryChecks: String(settings.automationRecoveryChecks ?? 3),
    smartStartEnabled: settings.smartStartEnabled,
    smartRecoveryEnabled: settings.smartRecoveryEnabled,
    smartRecoveryBackoff: settings.smartRecoveryBackoff,
    caseSensitive: settings.caseSensitive,
    smartFields: Object.fromEntries(dashboardSmartFields.map((key) => [key, settings[key]])),
    smartDisabledMarkers: settings.smartDisabledMarkers,
    smartConfirmationReaction: settings.smartConfirmationReaction,
    smartInputReaction: settings.smartInputReaction,
  };
}

export function dashboardEditorSettings(
  global: Partial<AutomationSettings>,
  draft: DashboardEditorDraft,
) {
  return automationSettings(global, {
    smartDisabledMarkers: draft.smartDisabledMarkers,
    smartConfirmationReaction: draft.smartConfirmationReaction,
    smartInputReaction: draft.smartInputReaction,
    automationMode: draft.automationMode as AutomationSettings['automationMode'],
    smartGuidance: draft.smartGuidance,
    smartStartEnabled: draft.smartStartEnabled,
    ...Object.fromEntries(dashboardSmartFields.map((key) => [key, draft.smartFields[key]])),
    smartWaitInitial: Number(draft.smartWaitInitial),
    smartWaitMax: Number(draft.smartWaitMax),
    smartWaitChecks: Number(draft.smartWaitChecks),
    smartWaitMinutes: Number(draft.smartWaitMinutes),
    smartErrorRetries: Number(draft.smartErrorRetries),
    smartRecoveryChecks: Number(draft.smartRecoveryChecks),
    smartRecoveryDelay: Number(draft.smartRecoveryDelay),
    smartClarifications: Number(draft.smartClarifications),
    smartRecoveryEnabled: draft.smartRecoveryEnabled,
    smartRecoveryBackoff: draft.smartRecoveryBackoff,
    message: draft.message,
    delay: Math.round(Number(draft.delay) * 1000),
    maxIterations: Number(draft.maxIterations),
    maxRunMinutes: Number(draft.maxRunMinutes),
    clearDraftBeforeSend: draft.clearDraftBeforeSend,
    contextRecoveryEnabled: draft.contextRecoveryEnabled,
    automationRecoveryEnabled: draft.automationRecoveryEnabled ?? true,
    contextRecoveryChecks: Number(draft.contextRecoveryChecks),
    automationRecoveryChecks: Number(draft.automationRecoveryChecks ?? 3),
    stopWord: draft.stopWord,
    matchMode: draft.matchMode as AutomationSettings['matchMode'],
    caseSensitive: draft.caseSensitive,
  });
}

export function dashboardEditorPreview(settings: AutomationSettings) {
  return smartStartPreview(settings);
}

export function dashboardProfileError(
  settings: AutomationSettings,
  inherit: boolean,
  remove: boolean,
) {
  return !remove && !inherit && validateSettings(settings);
}
