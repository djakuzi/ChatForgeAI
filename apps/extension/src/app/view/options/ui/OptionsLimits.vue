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
  <label class="check">
    <input id="contextRecoveryEnabled" name="contextRecoveryEnabled" type="checkbox" />
    Восстанавливать контекст чата
  </label>
  <div class="field">
    <label for="contextRecoveryChecks">Попыток до успешного продолжения</label>
    <input
      id="contextRecoveryChecks"
      name="contextRecoveryChecks"
      type="number"
      min="1"
      max="10"
      required
      aria-describedby="contextRecoveryChecks-error"
    />
    <p class="field-help">Счётчик сбрасывается после подтверждённой автоматической отправки.</p>
    <p class="field-error" id="contextRecoveryChecks-error"></p>
  </div>
</template>
