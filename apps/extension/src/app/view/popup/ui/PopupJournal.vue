<script setup lang="ts">
import { usePopupListsStore } from './lists-store';

const store = usePopupListsStore();
</script>

<template>
  <li v-for="(row, index) in store.journal.rows" :key="index">
    <time>{{ row.time }}</time>
    <span :class="row.icon" aria-hidden="true"></span>
    <span :title="row.title">{{ row.message }}</span>
  </li>
  <li v-if="!store.journal.rows.length" class="log-empty">
    <strong>{{ store.journal.count ? 'Нет совпадений' : 'Журнал пуст' }}</strong>
    <span>
      {{ store.journal.count ? 'Выберите другой фильтр.' : 'События появятся после запуска.' }}
    </span>
  </li>
</template>
