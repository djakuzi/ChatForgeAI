import { defineStore } from 'pinia';
import { shallowRef } from 'vue';
import type { popupRunStatus } from '../../../src/app/popup/status-presenter';

type RunStatus = Partial<ReturnType<typeof popupRunStatus>>;

export const usePopupStatusStore = defineStore('popup-status', () => {
  const state = shallowRef<RunStatus>({});

  function render(value: RunStatus) {
    state.value = { ...state.value, ...value };
  }

  return { state, render };
});
