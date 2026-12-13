import {
  createSecureStorage,
  createVaultCrypto,
  createVaultKeyRepository,
} from '../../../core/platform/storage/vault';
import {
  createSmartJournalStorage,
} from '../../domain/automation/smart/repository/smart-journal-storage';
import {
  createOrchestratorAccess,
  registerOrchestratorMessages,
} from '../../domain/orchestrator/api/orchestrator-access';
import {
  createOrchestratorLegacySource,
} from '../../domain/orchestrator/migration/orchestrator-legacy-source';
import {
  createOrchestratorMigration,
} from '../../domain/orchestrator/migration/orchestrator-migration';
import {
  createOrchestratorMigrationCheckpoint,
} from '../../domain/orchestrator/migration/orchestrator-migration-checkpoint';
import {
  createOrchestratorMigrationCoordinator,
} from '../../domain/orchestrator/migration/orchestrator-migration-coordinator';
import {
  createOrchestratorRecords,
} from '../../domain/orchestrator/repository/orchestrator-records';
import { registerPrivacyConsentMessages } from '../../domain/privacy/api/privacy-bridge';
import { createPrivacyConsentRepository } from '../../domain/privacy/repository/privacy-consent';
import {
  createPrivacyAdmission,
  registerPrivacyAdmissionMessages,
} from '../../domain/privacy/runtime/privacy-admission';
import { createPrivacyLifecycle } from '../../domain/privacy/runtime/privacy-lifecycle';
import {
  createManagerStorage,
  registerManagerStorageMessages,
} from '../../domain/sessions/repository/manager-storage';
import {
  createSettingsAccess,
  registerSettingsMessages,
} from '../../domain/settings/api/settings-access';
import {
  createGlobalSettingsRepository,
} from '../../domain/settings/repository/settings-migration';
import { DEFAULTS, validateSettings } from '../../domain/settings/settings';
import type { GitHubRequest } from '../../../core/integrations/github/type';
import type {
  OrchestratorRecords,
  RecordsAuthorization,
} from '../../domain/orchestrator/repository/orchestrator-records.type';
import type { OrchestratorRepository } from '../../domain/orchestrator/repository/orchestrator.type';
import type { WorkerHost, WorkerPlatform } from './type';

declare const chrome: WorkerPlatform;
// Temporary classic boundary until the Orchestrator business repository is migrated.
declare function protectedOrchestratorStoreApi(
  records: OrchestratorRecords,
  revision: number,
  authorize: RecordsAuthorization,
  request?: GitHubRequest,
): OrchestratorRepository;

// Strict release candidate: no legacy admission without explicit policy consent.
// Public distribution is separately gated by release-privacy-check and the approved policy.
(() => {
  const host = globalThis as typeof globalThis & WorkerHost;
  const platform = chrome;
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
  const orchestratorVault = (authorize: () => Promise<boolean>) => createSecureStorage(keys, authorize);
  function orchestratorContext(signal: AbortSignal) {
    const authorize = async (value: number) =>
      !signal.aborted && (await host.privacyAdmission.authorize(value)) && !signal.aborted;
    return {
      authorize,
      admission: { authorize },
      lifecycle: { authorize },
      legacy: platform.storage.local,
      source: (revision: number) =>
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
      const request: GitHubRequest = async (url, options) => {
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
