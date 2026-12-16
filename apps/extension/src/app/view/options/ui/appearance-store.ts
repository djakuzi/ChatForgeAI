import { defineStore } from 'pinia';
import { ref } from 'vue';

// The native form remains the draft authority during the incremental cutover.
export const useOptionsAppearanceStore = defineStore('options-appearance', () => {
  const theme = ref('system');

  function render(value: string) {
    theme.value = value;
  }

  return { theme, render };
});
