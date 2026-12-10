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
    quiesce: () => globalThis.stopPrivacyRuntime(),
    reset: () => globalThis.resetPrivacyRuntime(),
  });
  // This unpublished branch still exercises legacy UI regressions. Remove draftPreview
  // before release; it never grants access after a recorded decision or pending stop.
  globalThis.privacyAdmission = createPrivacyAdmission(lifecycle, { draftPreview: true });
  registerPrivacyAdmissionMessages(chrome.runtime, globalThis.privacyAdmission);
  registerPrivacyConsentMessages(chrome.runtime, lifecycle, null);
})();
