<script setup lang="ts">
import OptionsNumberField from './OptionsNumberField.vue';

const rows = [
  [
    { name: 'smartWaitInitial', label: 'Первый интервал, сек.', min: 5, max: 600 },
    { name: 'smartWaitMax', label: 'Максимальный интервал, сек.', min: 5, max: 600 },
  ],
  [
    { name: 'smartWaitChecks', label: 'Проверок одного события', min: 1, max: 20 },
    { name: 'smartWaitMinutes', label: 'Предельное ожидание, мин.', min: 1, max: 60 },
  ],
  [
    { name: 'smartErrorRetries', label: 'Попыток исправления ошибки модели', min: 0, max: 5 },
    { name: 'smartClarifications', label: 'Уточнений статуса', min: 0, max: 3 },
  ],
];
</script>

<template>
  <div class="field">
    <label for="smartGuidance">Дополнительные инструкции</label>
    <textarea
      id="smartGuidance"
      name="smartGuidance"
      rows="5"
      maxlength="4000"
      aria-describedby="smartGuidance-help smartGuidance-error"
    ></textarea>
    <p class="field-help" id="smartGuidance-help">
      Добавляются к стартовому шаблону. Можно оставить пустыми.
    </p>
    <p class="field-error" id="smartGuidance-error"></p>
  </div>
  <p class="field-help">
    Интервал удваивается после каждой проверки события до заданного максимума. Лимит отправок
    остаётся общим для всех автоматических сообщений.
  </p>
  <div v-for="row in rows" :key="row[0].name" class="field-row">
    <OptionsNumberField v-for="field in row" :key="field.name" v-bind="field" />
  </div>
</template>
