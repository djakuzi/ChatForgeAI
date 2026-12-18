type ValidationField = {
  name: string;
  value: string;
  disabled: boolean;
  willValidate: boolean;
  validity: { valid: boolean };
  validationMessage: string;
};

const messages: Record<string, string> = {
  smartGuidance: 'Не более 4000 символов.',
  smartWaitInitial: 'Укажите целое число от 5 до 600 секунд.',
  smartWaitMax: 'Укажите целое число от 5 до 600 секунд.',
  smartWaitChecks: 'Укажите целое число от 1 до 20.',
  smartWaitMinutes: 'Укажите целое число от 1 до 60 минут.',
  smartErrorRetries: 'Укажите целое число от 0 до 5.',
  smartClarifications: 'Укажите целое число от 0 до 3.',
  message: 'Введите сообщение в одной строке.',
  delay: 'Укажите число от 0 до 3600 секунд.',
  maxIterations: 'Укажите целое число от 1 до 10000.',
  maxRunMinutes: 'Укажите целое число от 0 до 10080 минут.',
  automationRecoveryChecks: 'Укажите целое число от 1 до 10.',
  contextRecoveryChecks: 'Укажите целое число от 1 до 10.',
  stopWord: 'Введите стоп-слово в одной строке.',
  uiTimeout: 'Укажите целое число от 3 до 120 секунд.',
  logLimit: 'Укажите целое число от 20 до 1000.',
};

export function optionsFieldIsInvalid(field: ValidationField) {
  return (
    !field.validity.valid || (['message', 'stopWord'].includes(field.name) && !field.value.trim())
  );
}

export function firstInvalidOptionsField<T extends ValidationField>(fields: readonly T[]) {
  return fields.find(
    (field) => field.name && !field.disabled && field.willValidate && optionsFieldIsInvalid(field),
  );
}

export function optionsFieldError(field: ValidationField) {
  return messages[field.name] || field.validationMessage || 'Проверьте значение.';
}

export function optionsErrorSection(error: string) {
  return /маркер/i.test(error)
    ? '#markers-title'
    : /шаблон|переменн|стратеги/i.test(error)
      ? '#prompts-title'
      : /интервал|лимиты Smart Task/i.test(error)
        ? '#smart-title'
        : /лимит времени|лимит отправок|восстановления контекста|восстановления автоматизации/i.test(
              error,
            )
          ? '#limits-title'
          : null;
}
