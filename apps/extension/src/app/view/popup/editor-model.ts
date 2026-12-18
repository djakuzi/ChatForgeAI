import {
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_TEMPLATE_FIELDS,
  invalidSmartMarker,
  validateSettings,
} from '../../domain/settings/settings';
import type { AutomationSettings, SmartMarker } from '../../domain/automation/runtime/type';

export type PromptKey = (typeof SMART_TASK_TEMPLATE_FIELDS)[number];

export type PopupEditorFields = {
  message: string;
  stopWord: string;
  delaySeconds: number;
  maxIterations: number;
  maxRunMinutes: number;
  clearDraftBeforeSend: boolean;
  contextRecoveryEnabled: boolean;
  automationRecoveryEnabled?: boolean;
  contextRecoveryChecks: number;
  automationRecoveryChecks?: number;
  smart?: {
    markers: Record<string, { value: string; enabled: boolean }>;
    prompts: Partial<Record<PromptKey, string>>;
    strategy: AutomationSettings['smartStrategy'];
    missing: AutomationSettings['smartMissingStatus'];
    guidance: string;
    recovery: boolean;
    startup: boolean;
    confirmationReaction: AutomationSettings['smartConfirmationReaction'];
    inputReaction: AutomationSettings['smartInputReaction'];
  };
};

export function readPopupEditor(base: AutomationSettings, fields: PopupEditorFields) {
  const smart = base.automationMode === 'smart' ? fields.smart : undefined;
  return {
    ...base,
    message: fields.message,
    stopWord: fields.stopWord,
    delay: Math.round(fields.delaySeconds * 1000),
    maxIterations: fields.maxIterations,
    maxRunMinutes: fields.maxRunMinutes,
    clearDraftBeforeSend: fields.clearDraftBeforeSend,
    contextRecoveryEnabled: fields.contextRecoveryEnabled,
    automationRecoveryEnabled:
      fields.automationRecoveryEnabled ?? base.automationRecoveryEnabled ?? true,
    contextRecoveryChecks: fields.contextRecoveryChecks,
    automationRecoveryChecks: fields.automationRecoveryChecks ?? base.automationRecoveryChecks ?? 3,
    ...(smart
      ? {
          ...Object.fromEntries(
            Object.entries(SMART_TASK_MARKER_FIELDS).map(([id, key]) => [
              key,
              smart.markers[id].value,
            ]),
          ),
          smartDisabledMarkers: Object.keys(SMART_TASK_MARKER_FIELDS).filter(
            (id) => !smart.markers[id].enabled,
          ) as SmartMarker[],
          ...smart.prompts,
          smartStrategy: smart.strategy,
          smartMissingStatus: smart.missing,
          smartGuidance: smart.guidance,
          smartRecoveryEnabled: smart.recovery,
          smartStartEnabled: smart.startup,
          smartConfirmationReaction: smart.confirmationReaction,
          smartInputReaction: smart.inputReaction,
        }
      : {}),
  };
}

export function popupEditorError(next: AutomationSettings) {
  const error = validateSettings(next);
  if (!error) return null;
  let section = 'main';
  let selector: string | null = '#quick-message';
  let prompt: PromptKey | null = null;
  if (/^Маркеры/.test(error)) {
    section = 'markers';
    selector = '#quick-marker-' + invalidSmartMarker(next);
  } else if (/шаблон|переменн/i.test(error)) {
    section = 'prompts';
    prompt = SMART_TASK_TEMPLATE_FIELDS.find((key) => error.endsWith(key)) || 'smartStartTemplate';
    selector = '#quick-prompt-text';
  } else if (/^Дополнительные инструкции/.test(error)) {
    section = 'prompts';
    prompt = 'smartStartTemplate';
    selector = '#quick-guidance';
  } else if (/восстановления контекста/.test(error)) {
    section = 'limits';
    selector = '#quick-context-checks';
  } else if (/восстановления автоматизации/.test(error)) {
    section = 'limits';
    selector = '#quick-automation-checks';
  } else if (/^(Задержка|Лимит отправок|Лимит времени)/.test(error)) {
    section = 'limits';
    selector = /^Задержка/.test(error)
      ? '#quick-delay'
      : /^Лимит отправок/.test(error)
        ? '#quick-limit'
        : '#quick-time';
  } else if (/^Стоп-слово/.test(error)) selector = '#quick-stop';
  else if (!/^Сообщение/.test(error)) selector = null;
  return { error, section, selector, prompt };
}
