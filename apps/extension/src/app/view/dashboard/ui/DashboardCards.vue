<script setup lang="ts">
import { useDashboardCardStore } from './card-store';
import type { CardAction } from './card.type';

const store = useDashboardCardStore();
const emit = defineEmits<{
  action: [id: number, action: CardAction];
  select: [id: number, checked: boolean];
}>();

function select(id: number, event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  store.select(id, checked);
  emit('select', id, checked);
}
</script>

<template>
  <article v-for="row in store.rows" :key="row.id" class="chat-card" :data-mode="row.mode">
    <div class="chat-heading">
      <label>
        <input type="checkbox" :checked="row.selected" @change="select(row.id, $event)" />
        <h3>{{ row.name }}</h3>
      </label>
      <span class="chat-state">{{ row.status }}</span>
    </div>
    <p class="chat-detail">{{ row.detail }}</p>
    <div class="chat-count">
      <span>Подтверждённые отправки</span>
      <strong>{{ row.count }} / {{ row.max }}</strong>
    </div>
    <progress :max="row.max" :value="row.progress" aria-label="Подтверждённые отправки"></progress>
    <p class="chat-parameters">{{ row.parameters }}</p>
    <div class="chat-footer">
      <button
        type="button"
        class="button button-primary"
        :disabled="row.primaryDisabled"
        @click="emit('action', row.id, row.primaryAction)"
      >
        {{ row.primaryLabel }}
      </button>
      <button
        type="button"
        class="button button-secondary"
        :disabled="row.stopDisabled"
        @click="emit('action', row.id, 'STOP')"
      >
        Стоп
      </button>
      <button type="button" class="button button-secondary" @click="emit('action', row.id, 'EDIT')">
        Параметры
      </button>
      <button type="button" class="button button-secondary" @click="emit('action', row.id, 'LOG')">
        Журнал
      </button>
      <button type="button" class="button button-secondary" @click="emit('action', row.id, 'OPEN')">
        Открыть
      </button>
    </div>
  </article>
</template>
