import { defineStore } from 'pinia';
import { ref } from 'vue';

// Only the rendered preview is reactive here; the existing presenter owns settings and RPC.
export const useOptionsPreviewStore = defineStore('options-preview', () => {
  const preview = ref('');

  function render(value: string) {
    preview.value = value;
  }

  return { preview, render };
});
