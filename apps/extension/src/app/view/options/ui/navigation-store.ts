import { defineStore } from 'pinia';
import { ref } from 'vue';

// The controller resolves the section and URL; Pinia projects the active link.
export const useOptionsNavigationStore = defineStore('options-navigation', () => {
  const activeHash = ref('#continuation-title');

  function render(hash: string) {
    activeHash.value = hash;
  }

  return { activeHash, render };
});
