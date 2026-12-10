'use strict';

// Publication preparation only. A draft is not consent, and no existing processing is authorized
// by this module. Activation requires a lifecycle gate covering every data-processing entry point.
(() => {
  const repository = createPrivacyConsentRepository({
    storage: chrome.storage.local,
    policy: { version: '0.1', active: false },
  });
  const lifecycle = createPrivacyLifecycle({
    repository,
    storage: chrome.storage.local,
    quiesce: async () => false, // No production stop coordinator is wired yet.
  });
  registerPrivacyConsentMessages(chrome.runtime, lifecycle, null);
})();
