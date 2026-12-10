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
  const keys = createVaultKeyRepository(createVaultCrypto());
  globalThis.globalSettingsAccess = createSettingsAccess({
    admission: globalThis.privacyAdmission,
    lifecycle,
    legacy: chrome.storage.local,
    lockApi: navigator.locks,
    protectedRepository(authorize) {
      const storage = createSecureStorage(keys, authorize);
      const repository = createGlobalSettingsRepository({
        storage,
        legacy: chrome.storage.local,
        defaults: DEFAULTS,
        validate: validateSettings,
        authorize,
      });
      return { repository, storage };
    },
  });
  registerSettingsMessages(chrome.runtime, globalThis.globalSettingsAccess);
  globalThis.managerStorage = createManagerStorage({
    admission: globalThis.privacyAdmission,
    lifecycle,
    legacy: chrome.storage.local,
    lockApi: navigator.locks,
    vault: (authorize) => createSecureStorage(keys, authorize),
  });
  registerManagerStorageMessages(chrome.runtime, globalThis.managerStorage);
  globalThis.smartJournalStorage = createSmartJournalStorage({
    admission: globalThis.privacyAdmission,
    lifecycle,
    legacy: chrome.storage.local,
    lockApi: navigator.locks,
    vault: (authorize) => createSecureStorage(keys, authorize),
  });
})();
