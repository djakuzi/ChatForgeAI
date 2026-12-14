import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import type { AutomationSettings } from '../../../src/app/domain/automation/runtime/type';
import { optionsSmartPreview } from '../../../src/app/options/settings-form';

// A derived settings candidate, not a second source of raw form input or persisted settings.
export const useOptionsDraftStore = defineStore('options-draft', () => {
  const candidate = shallowRef<AutomationSettings | null>(null);
  const preview = computed(() => (candidate.value ? optionsSmartPreview(candidate.value) : ''));

  function render(settings: AutomationSettings | null) {
    candidate.value = settings;
  }

  return { candidate, preview, render };
});
