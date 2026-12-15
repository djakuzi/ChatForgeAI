<script setup lang="ts">
import { shallowRef } from 'vue';
import type { HistoryProjection, SavedChatProjection } from './dashboard-view.type';

defineProps<{
  metricsTarget: Element;
  summaryTarget: Element;
  savedChatsTarget: Element;
  onOpen: (url: string) => void;
  onForget: (key: string) => void;
}>();

const projection = shallowRef<HistoryProjection>();
const savedChats = shallowRef<SavedChatProjection[]>([]);

function render(nextProjection: HistoryProjection, nextSavedChats: SavedChatProjection[]) {
  projection.value = nextProjection;
  savedChats.value = nextSavedChats;
}

defineExpose({ render });
</script>

<template>
  <li v-for="(entry, index) in projection?.entries ?? []" :key="index">{{ entry }}</li>
  <Teleport :to="metricsTarget">
    <template v-if="projection">
      <div>
        <span>Запусков</span><strong id="history-total">{{ projection.stats.total }}</strong>
      </div>
      <div>
        <span>Завершено</span
        ><strong id="history-completed">{{ projection.stats.completed }}</strong>
      </div>
      <div>
        <span>Достигнут лимит</span><strong id="history-limit">{{ projection.stats.limit }}</strong>
      </div>
      <div>
        <span>Требуют внимания</span
        ><strong id="history-attention">{{ projection.stats.attention }}</strong>
      </div>
    </template>
  </Teleport>
  <Teleport :to="summaryTarget">
    <template v-if="projection">{{ projection.summary }}</template>
  </Teleport>
  <Teleport :to="savedChatsTarget">
    <template v-if="savedChats.length">
      <!-- Preserve contiguous textContent of the native saved-chat row. -->
      <!-- prettier-ignore -->
      <div v-for="chat in savedChats" :key="chat.key" class="chat-footer"><span>{{ chat.name }}</span><button class="button button-secondary" type="button" @click="onOpen(chat.url)">Открыть</button><button class="button button-secondary" type="button" @click="onForget(chat.key)">Удалить</button></div>
    </template>
    <template v-else>Нет сохранённых настроек чатов.</template>
  </Teleport>
</template>
