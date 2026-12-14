<script setup lang="ts">
import { useOptionsDraftStore } from './draft-store';

const store = useOptionsDraftStore();
</script>

<template>
  <label for="smart-start-preview">Предпросмотр стартового сообщения</label>
  <textarea id="smart-start-preview" rows="5" readonly :value="store.preview"></textarea>
</template>
