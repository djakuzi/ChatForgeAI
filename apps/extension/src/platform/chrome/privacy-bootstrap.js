'use strict';

// Publication preparation only. A draft is not consent, and no existing processing is authorized
// by this module. Activation requires a lifecycle gate covering every data-processing entry point.
(() => {
  const repository = createPrivacyConsentRepository({
    storage: chrome.storage.local,
    policy: { version: '0.1', active: false },
  });
  registerPrivacyConsentMessages(chrome.runtime, repository, null, async () => {
    throw Error('Privacy policy is not active');
  });
})();
