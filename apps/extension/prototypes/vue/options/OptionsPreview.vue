<script setup lang="ts">
import { useOptionsPreviewStore } from './preview-store';

const store = useOptionsPreviewStore();
</script>

<template>
  <label for="smart-start-preview">Предпросмотр стартового сообщения</label>
  <textarea id="smart-start-preview" rows="5" readonly :value="store.preview"></textarea>
</template>
