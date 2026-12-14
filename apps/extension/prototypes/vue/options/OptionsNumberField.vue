<script setup lang="ts">
defineProps<{
  name: string;
  label: string;
  min: number;
  max: number;
  noticeOnly?: boolean;
}>();
</script>

<template>
  <div class="field">
    <label :for="name">{{ label }}</label>
    <input
      :id="name"
      :name="name"
      type="number"
      :min="min"
      :max="max"
      step="1"
      required
      :aria-describedby="noticeOnly ? undefined : name + '-error'"
    />
    <p v-if="!noticeOnly" :id="name + '-error'" class="field-error"></p>
  </div>
</template>
