<script setup lang="ts">
defineProps<{
  name: string;
  label: string;
  min: number;
  max: number;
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
      :aria-describedby="name + '-error'"
    />
    <p :id="name + '-error'" class="field-error"></p>
  </div>
</template>
