<template>
  <div class="field">
    <label for="maxIterations">Лимит отправок</label
    ><input
      id="maxIterations"
      name="maxIterations"
      type="number"
      min="1"
      max="10000"
      step="1"
      required
      aria-describedby="limit-help maxIterations-error"
    />
    <p class="field-help" id="limit-help">Максимум за один запуск.</p>
    <p class="field-error" id="maxIterations-error"></p>
  </div>
  <div class="field">
    <label for="maxRunMinutes">Лимит времени, мин.</label>
    <input
      id="maxRunMinutes"
      name="maxRunMinutes"
      type="number"
      min="0"
      max="10080"
      required
      aria-describedby="maxRunMinutes-error"
    />
    <p class="field-help">0 — без ограничения. Не прерывает уже начатую генерацию.</p>
    <p class="field-error" id="maxRunMinutes-error"></p>
  </div>
  <h3 class="context-recovery-title">Восстановление контекста</h3>
  <label class="check">
    <input id="clearDraftBeforeSend" name="clearDraftBeforeSend" type="checkbox" />
    Автоматически очищать черновик
  </label>
  <label class="check">
    <input id="contextRecoveryEnabled" name="contextRecoveryEnabled" type="checkbox" />
    Восстанавливать контекст чата
  </label>
  <div class="field">
    <label for="contextRecoveryChecks">Лимит попыток восстановления</label>
    <input
      id="contextRecoveryChecks"
      name="contextRecoveryChecks"
      type="number"
      min="1"
      max="10"
      required
      aria-describedby="contextRecoveryChecks-error"
    />
    <p class="field-help">После успешной автоотправки счётчик сбрасывается.</p>
    <p class="field-error" id="contextRecoveryChecks-error"></p>
  </div>
  <label class="check">
    <input id="automationRecoveryEnabled" name="automationRecoveryEnabled" type="checkbox" />
    Восстанавливать автоматизацию
  </label>
  <div class="field">
    <label for="automationRecoveryChecks">Лимит попыток восстановления автоматизации</label>
    <input
      id="automationRecoveryChecks"
      name="automationRecoveryChecks"
      type="number"
      min="1"
      max="10"
      required
      aria-describedby="automationRecoveryChecks-error"
    />
    <p class="field-help">Счётчик сбрасывается после возвращения к штатному циклу.</p>
    <p class="field-error" id="automationRecoveryChecks-error"></p>
  </div>
</template>
