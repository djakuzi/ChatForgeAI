'use strict';

// Strict release candidate: no legacy admission without explicit policy consent.
// Public distribution is separately gated by release-privacy-check and the approved policy.
(() => {
  const host = /** @type {typeof globalThis & import('./type').WorkerHost} */ (globalThis);
  const platform = /** @type {import('./type').WorkerPlatform} */ (
    /** @type {unknown} */ (chrome)
  );
  const repository = createPrivacyConsentRepository({
    storage: platform.storage.local,
    policy: { version: '1.0', active: true },
  });
  const lifecycle = createPrivacyLifecycle({
    repository,
    storage: platform.storage.local,
    quiesce: () => host.stopPrivacyRuntime(),
    reset: () => host.resetPrivacyRuntime(),
  });
  host.privacyAdmission = createPrivacyAdmission(lifecycle, { draftPreview: false });
  registerPrivacyAdmissionMessages(platform.runtime, host.privacyAdmission);
  registerPrivacyConsentMessages(
    platform.runtime,
    lifecycle,
    'https://djakuzi.github.io/ChatForgeAI/docs/legal/privacy-policy/',
  );
  const keys = createVaultKeyRepository(createVaultCrypto());
  host.globalSettingsAccess = createSettingsAccess({
    admission: host.privacyAdmission,
    lifecycle,
    legacy: platform.storage.local,
    lockApi: navigator.locks,
    protectedRepository(authorize) {
      const storage = createSecureStorage(keys, authorize);
      const repository = createGlobalSettingsRepository({
        storage,
        legacy: platform.storage.local,
        defaults: DEFAULTS,
        validate: validateSettings,
        authorize,
      });
      return { repository, storage };
    },
  });
  registerSettingsMessages(platform.runtime, host.globalSettingsAccess);
  host.managerStorage = createManagerStorage({
    admission: host.privacyAdmission,
    lifecycle,
    legacy: platform.storage.local,
    lockApi: navigator.locks,
    vault: (authorize) => createSecureStorage(keys, authorize),
  });
  registerManagerStorageMessages(platform.runtime, host.managerStorage);
  /** @param {() => Promise<boolean>} authorize */
  const orchestratorVault = (authorize) => createSecureStorage(keys, authorize);
  /** @param {AbortSignal} signal */
  function orchestratorContext(signal) {
    /** @param {number} value */
    const authorize = async (value) =>
      !signal.aborted && (await host.privacyAdmission.authorize(value)) && !signal.aborted;
    return {
      authorize,
      admission: { authorize },
      lifecycle: { authorize },
      legacy: platform.storage.local,
      source: (/** @type {number} */ revision) =>
        createOrchestratorLegacySource({ authorize: () => authorize(revision) }),
      vault: orchestratorVault,
      lockApi: navigator.locks,
    };
  }
  host.orchestratorAccess = createOrchestratorAccess({
    admission: host.privacyAdmission,
    async advanceMigration(revision, signal) {
      const context = orchestratorContext(signal);
      const coordinator = createOrchestratorMigrationCoordinator({
        ...context,
        checkpoint: createOrchestratorMigrationCheckpoint(context),
        legacyMigration: createOrchestratorMigration({
          ...context,
          source: context.source(revision),
        }),
      });
      return coordinator.advance(revision);
    },
    async openStore(revision, signal) {
      const { authorize, admission, lifecycle: protectedLifecycle } = orchestratorContext(signal);
      if (!(await authorize(revision))) throw Error('Orchestrator access not authorized');
      const flags = await platform.storage.local.get('orchestratorVaultState');
      if (flags.orchestratorVaultState !== 'ready')
        throw Error('Orchestrator migration incomplete');
      if (!(await authorize(revision))) throw Error('Orchestrator access not authorized');
      const records = createOrchestratorRecords({
        admission,
        lifecycle: protectedLifecycle,
        vault: orchestratorVault,
        lockApi: navigator.locks,
      });
      /** @type {import('../../../core/integrations/github/type').GitHubRequest} */
      const request = async (url, options) => {
        if (!(await authorize(revision))) throw Error('Orchestrator access not authorized');
        const signals = options.signal ? [signal, options.signal] : [signal];
        return fetch(url, { ...options, signal: AbortSignal.any(signals) });
      };
      return protectedOrchestratorStoreApi(records, revision, authorize, request);
    },
  });
  registerOrchestratorMessages(platform.runtime, host.orchestratorAccess);
  host.smartJournalStorage = createSmartJournalStorage({
    admission: host.privacyAdmission,
    lifecycle,
    legacy: platform.storage.local,
    lockApi: navigator.locks,
    vault: (authorize) => createSecureStorage(keys, authorize),
  });
})();
