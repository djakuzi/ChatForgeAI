<script setup lang="ts">
import { usePopupListsStore } from './lists-store';

const store = usePopupListsStore();
</script>

<template>
  <li v-for="(check, index) in store.checks" :key="index" :data-state="check.state">
    <div class="check-row" :title="check.state === 'ok' ? check.detail : undefined">
      <span :class="check.icon" aria-hidden="true"></span>
      <span class="check-label">{{ check.label }}</span>
      <span class="check-state">{{ check.labelState }}</span>
    </div>
    <p v-if="check.state !== 'ok'" class="check-detail">{{ check.detail }}</p>
  </li>
  <li v-if="!store.checks.length">Проверки пока недоступны.</li>
</template>
