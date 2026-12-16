<script setup lang="ts">
import OptionsPreview from './OptionsPreview.vue';

const variablesHelp =
  'Переменные: {{statusRule}}, {{continue}}, {{completed}}, {{waiting}}, {{confirmation}}, ' +
  '{{input}}, {{error}}, {{blocked}}. В стартовом шаблоне обязательны statusRule и переменные активных маркеров.';

const templates = [
  { name: 'smartStartTemplate', label: 'Стартовый промпт', rows: 8, max: 8000 },
  { name: 'smartContinuePrompt', label: 'Контекстное продолжение', rows: 2, max: 2000 },
  { name: 'smartWaitPrompt', label: 'Проверка события', rows: 2, max: 2000 },
  { name: 'smartErrorPrompt', label: 'Восстановление', rows: 2, max: 2000 },
  { name: 'smartClarifyPrompt', label: 'Уточнение статуса', rows: 2, max: 2000 },
];
</script>

<template>
  <div class="field">
    <label for="smartStrategy">Стратегия</label>
    <select id="smartStrategy" name="smartStrategy">
      <option value="minimal">Минимальная</option>
      <option value="contextual">Контекстная</option>
    </select>
  </div>
  <div class="field">
    <label for="smartMissingStatus">Ответ без маркера</label>
    <select id="smartMissingStatus" name="smartMissingStatus">
      <option value="auto">По стратегии</option>
      <option value="continue">Продолжить</option>
      <option value="clarify">Уточнить статус</option>
      <option value="pause">Пауза</option>
    </select>
  </div>
  <label class="check">
    <input id="smartStartEnabled" name="smartStartEnabled" type="checkbox" />
    Отправлять стартовые инструкции
  </label>
  <p class="field-help">
    Минимальная стратегия использует обычное сообщение продолжения. Без стартовых инструкций
    предполагается, что задача и маркеры уже согласованы в чате.
  </p>
  <div v-for="field in templates" :key="field.name" class="field">
    <label :for="field.name">{{ field.label }}</label>
    <textarea
      :id="field.name"
      :name="field.name"
      :rows="field.rows"
      :maxlength="field.max"
      required
    ></textarea>
  </div>
  <p class="field-help">{{ variablesHelp }}</p>
  <div class="field">
    <OptionsPreview />
  </div>
  <button id="reset-smart-prompts" class="button button-secondary" type="button">
    Сбросить промпты и стратегию
  </button>
</template>
