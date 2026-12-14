import { defineStore } from 'pinia';
import { shallowRef } from 'vue';
import { createConsentPresenter } from '../../src/app/privacy/consent-presenter';
import type { RuntimePort } from '../../src/core/platform/tool/messaging/type';

type StorageListener = (changes: Record<string, unknown>, area: string) => void;

declare const chrome: {
  runtime: RuntimePort;
  storage: {
    onChanged: {
      addListener: (listener: StorageListener) => void;
      removeListener: (listener: StorageListener) => void;
    };
  };
};

// Pinia owns the reactive view only. RPC sequencing remains in the presenter.
export const useConsentStore = defineStore('consent', () => {
  const presenter = createConsentPresenter(chrome.runtime, (next) => {
    view.value = next;
  });
  const view = shallowRef(presenter.view());
  const request = presenter.request;
  const changed: StorageListener = (changes, area) => {
    if (area === 'local' && (changes.privacyConsent || changes.privacyStopPending)) request('get');
  };

  function start() {
    chrome.storage.onChanged.addListener(changed);
    return request('get');
  }

  function dispose() {
    chrome.storage.onChanged.removeListener(changed);
  }

  return { view, request, start, dispose };
});
