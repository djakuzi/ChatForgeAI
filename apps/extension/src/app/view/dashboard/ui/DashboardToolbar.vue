<script setup lang="ts">
import { ref, watchPostEffect } from 'vue';
import type { DashboardControlsData, DashboardGroupAction } from './dashboard-view.type';

const props = defineProps<{ controls: DashboardControlsData }>();
const emit = defineEmits<{ select: [checked: boolean]; action: [action: DashboardGroupAction] }>();
const selectAll = ref<HTMLInputElement | null>(null);

watchPostEffect(() => {
  if (selectAll.value) selectAll.value.indeterminate = props.controls.selectIndeterminate;
});

function select(event: Event) {
  emit('select', (event.target as HTMLInputElement).checked);
}
</script>

<template>
  <label class="manager-selection">
    <input
      id="select-all"
      ref="selectAll"
      type="checkbox"
      :disabled="controls.selectDisabled"
      :checked="controls.selectChecked"
      @change="select"
    />
    Выбрать все
  </label>
  <div class="manager-actions" role="group" aria-label="Выбранные чаты">
    <button
      id="start-selected"
      class="button button-primary"
      type="button"
      :disabled="controls.startDisabled"
      @click="emit('action', 'START')"
    >
      Запустить
    </button>
    <button
      id="pause-selected"
      class="button button-secondary"
      type="button"
      :disabled="controls.pauseDisabled"
      @click="emit('action', 'PAUSE')"
    >
      Пауза
    </button>
    <button
      id="resume-selected"
      class="button button-secondary"
      type="button"
      :disabled="controls.resumeDisabled"
      @click="emit('action', 'RESUME')"
    >
      Продолжить
    </button>
    <button
      id="stop-selected"
      class="button button-secondary"
      type="button"
      :disabled="controls.stopDisabled"
      @click="emit('action', 'STOP')"
    >
      Стоп
    </button>
  </div>
  <button
    id="stop-all"
    class="button button-quiet"
    type="button"
    :disabled="controls.stopAllDisabled"
    @click="emit('action', 'STOP_ALL')"
  >
    Остановить все
  </button>
</template>
