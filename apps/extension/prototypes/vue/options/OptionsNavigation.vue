<script setup lang="ts">
import { useOptionsNavigationStore } from './navigation-store';

const store = useOptionsNavigationStore();
</script>

<template>
  <div class="settings-nav-label">Автоматизация чатов</div>
  <a href="#continuation-title" :aria-current="store.activeHash === '#continuation-title' ? 'location' : undefined">Основные параметры</a>
  <a href="#smart-title" :aria-current="store.activeHash === '#smart-title' ? 'location' : undefined">Smart Task</a>
  <a href="#markers-title" :aria-current="store.activeHash === '#markers-title' ? 'location' : undefined">Маркеры</a>
  <a href="#prompts-title" :aria-current="store.activeHash === '#prompts-title' ? 'location' : undefined">Промпты</a>
  <a href="#recovery-title" :aria-current="store.activeHash === '#recovery-title' ? 'location' : undefined">Восстановление</a>
  <a href="#limits-title" :aria-current="store.activeHash === '#limits-title' ? 'location' : undefined">Лимиты</a>
  <a href="#stop-title" :aria-current="store.activeHash === '#stop-title' ? 'location' : undefined">Завершение Classic</a>
  <div class="settings-nav-label">Приложение</div>
  <a href="#appearance-title" :aria-current="store.activeHash === '#appearance-title' ? 'location' : undefined">Внешний вид</a>
  <a href="#diagnostics-title" :aria-current="store.activeHash === '#diagnostics-title' ? 'location' : undefined">Диагностика</a>
</template>
