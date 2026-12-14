import { defineStore } from 'pinia';
import { shallowRef } from 'vue';
import type { popupParameters } from '../../../src/app/popup/parameters-presenter';

type Parameters = ReturnType<typeof popupParameters>;

export const usePopupParametersStore = defineStore('popup-parameters', () => {
  const parameters = shallowRef<Parameters | null>(null);

  function render(value: Parameters) {
    parameters.value = value;
  }

  return { parameters, render };
});
