<script setup lang="ts">
import { shallowRef } from 'vue';

const entries = shallowRef<string[]>([]);

function render(next: string[]) {
  entries.value = next;
}

defineExpose({ render });
</script>

<template>
  <h2>Журнал чата</h2>
  <ul id="chat-log" class="manager-history">
    <li v-for="(entry, index) in entries" :key="index">{{ entry }}</li>
  </ul>
  <button id="close-log" class="button button-secondary" type="button">Закрыть</button>
</template>
