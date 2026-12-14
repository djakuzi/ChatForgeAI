<script setup lang="ts">
import { useOptionsAppearanceStore } from './appearance-store';

const store = useOptionsAppearanceStore();
const themes = [
  ['light', 'Светлая'],
  ['dark', 'Тёмная'],
  ['system', 'Системная'],
];
</script>

<template>
  <legend>Цветовая тема</legend>
  <div class="theme-choices">
    <label v-for="[value, label] in themes" :key="value" class="theme-choice">
      <input type="radio" name="theme" :value="value" :checked="store.theme === value" />
      <span class="theme-preview" :class="'preview-' + value" aria-hidden="true"
        ><i></i><b></b
      ></span>
      <span>{{ label }}</span>
    </label>
  </div>
  <p class="field-help">Системная тема автоматически меняется вместе с устройством.</p>
</template>
