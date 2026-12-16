<script setup lang="ts">
import {
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_MARKER_LABELS,
} from '../../../domain/settings/settings';
const markers = Object.entries(SMART_TASK_MARKER_FIELDS).map(([id, name]) => ({
  id,
  name,
  label: SMART_TASK_MARKER_LABELS[id as keyof typeof SMART_TASK_MARKER_LABELS],
}));
</script>

<template>
  <div v-for="marker in markers" :key="marker.id" class="marker-setting">
    <label class="check">
      <input :id="'enabled-' + marker.id" type="checkbox" />
      <span
        ><strong>{{ marker.label }} активен</strong></span
      >
    </label>
    <div class="field">
      <label :for="marker.name">Текст маркера: {{ marker.label }}</label>
      <input :id="marker.name" :name="marker.name" maxlength="64" required />
    </div>
  </div>
  <p class="field-help">
    Отключение текстового маркера не отменяет обязательное разрешение, необходимость данных или
    ограничения сервиса. Если отключённый защитный маркер всё же встретится, запуск приостановится.
  </p>
  <div class="field">
    <label for="smartConfirmationReaction">Если распознан запрос подтверждения</label>
    <select id="smartConfirmationReaction" name="smartConfirmationReaction">
      <option value="pause">Пауза</option>
      <option value="other_work">Продолжить другую работу</option>
    </select>
  </div>
  <div class="field">
    <label for="smartInputReaction">Если распознан запрос данных</label>
    <select id="smartInputReaction" name="smartInputReaction">
      <option value="pause">Пауза</option>
      <option value="other_work">Продолжить другую работу</option>
    </select>
  </div>
  <p class="field-help">
    «Продолжить другую работу» не разрешает ожидающее действие. Если независимой работы нет, задача
    должна дождаться пользователя.
  </p>
</template>
