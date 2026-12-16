<script setup lang="ts">
import { useOptionsNavigationStore } from './navigation-store';

const store = useOptionsNavigationStore();
const groups = [
  {
    label: 'Автоматизация чатов',
    links: [
      ['#continuation-title', 'Основные параметры'],
      ['#smart-title', 'Smart Task'],
      ['#markers-title', 'Маркеры'],
      ['#prompts-title', 'Промпты'],
      ['#recovery-title', 'Восстановление'],
      ['#limits-title', 'Лимиты'],
      ['#stop-title', 'Завершение Classic'],
    ],
  },
  {
    label: 'Приложение',
    links: [
      ['#appearance-title', 'Внешний вид'],
      ['#diagnostics-title', 'Диагностика'],
    ],
  },
];
</script>

<template>
  <template v-for="group in groups" :key="group.label">
    <div class="settings-nav-label">{{ group.label }}</div>
    <a
      v-for="[hash, label] in group.links"
      :key="hash"
      :href="hash"
      :aria-current="store.activeHash === hash ? 'location' : undefined"
    >
      {{ label }}
    </a>
  </template>
</template>
