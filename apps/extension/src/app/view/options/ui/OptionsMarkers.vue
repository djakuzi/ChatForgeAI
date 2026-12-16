<script setup lang="ts">
const markers = [
  ['smartContinueMarker', 'Продолжение'],
  ['smartCompletedMarker', 'Завершение'],
  ['smartWaitingMarker', 'Ожидание'],
  ['smartConfirmationMarker', 'Подтверждение'],
  ['smartInputMarker', 'Необходима информация'],
  ['smartErrorMarker', 'Ошибка'],
  ['smartBlockedMarker', 'Блокировка'],
];
</script>

<template>
  <div v-for="[name, label] in markers" :key="name" class="field">
    <label :for="name">{{ label }}</label>
    <input :id="name" :name="name" maxlength="64" required />
  </div>
</template>
