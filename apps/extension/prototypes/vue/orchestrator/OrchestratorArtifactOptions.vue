<script setup lang="ts">
import type { ArtifactOptions } from '../../../src/app/orchestrator/task-view';

defineProps<{ options: ArtifactOptions }>();
</script>

<template>
  <option v-for="option in options" :key="option.value" :value="option.value">
    {{ option.label }}
  </option>
</template>
