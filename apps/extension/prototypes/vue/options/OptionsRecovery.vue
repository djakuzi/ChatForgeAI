<script setup lang="ts">
import OptionsNumberField from './OptionsNumberField.vue';
</script>

<template>
  <label class="check">
    <input id="smartRecoveryEnabled" name="smartRecoveryEnabled" type="checkbox" />
    Автоматически восстанавливаться
  </label>
  <div class="field-row">
    <OptionsNumberField
      name="smartRecoveryChecks"
      label="Проверок за запуск"
      :min="1"
      :max="10"
      notice-only
    />
    <OptionsNumberField
      name="smartRecoveryDelay"
      label="Первый интервал, сек."
      :min="5"
      :max="600"
      notice-only
    />
  </div>
  <label class="check">
    <input id="smartRecoveryBackoff" name="smartRecoveryBackoff" type="checkbox" />
    Удваивать интервал до 600 секунд
  </label>
  <p class="field-help">
    Проверяет соединение и редактор, повторяет однозначно прерванную генерацию.
    Неподтверждённые отправки, запросы разрешения и лимиты сервиса требуют проверки
    пользователем.
  </p>
</template>
