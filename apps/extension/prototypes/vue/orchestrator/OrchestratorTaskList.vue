<script setup lang="ts">
import { shallowRef } from 'vue';
import type { TaskRows } from '../../../src/app/orchestrator/task-view';

const emit = defineEmits<{ select: [id: string] }>();
const rows = shallowRef<TaskRows>([]);

function render(next: TaskRows) {
  rows.value = next;
}

defineExpose({ render });
</script>

<template>
  <p v-if="!rows.length" class="manager-empty">Задач пока нет.</p>
  <button
    v-for="task in rows"
    :key="task.id"
    class="button button-secondary orchestrator-task"
    type="button"
    :aria-pressed="task.selected"
    @click="emit('select', task.id)"
  >
    <strong>{{ task.title }}</strong>
    <span>{{ task.status }}</span>
  </button>
</template>
