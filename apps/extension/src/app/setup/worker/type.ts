import type { SmartJournalStorage } from '../../domain/automation/smart/repository/smart-journal-storage.type';
import type {
  OrchestratorAccess,
  OrchestratorMessageRuntime,
} from '../../domain/orchestrator/api/orchestrator-access.type';
import type { PrivacyShutdown } from '../../domain/privacy/runtime/shutdown.type';
import type {
  PrivacyAdmission,
  PrivacyAdmissionRuntime,
  PrivacyConsentRuntime,
} from '../../domain/privacy/type';
import type {
  ManagerStorage,
  ManagerStorageRuntime,
} from '../../domain/sessions/repository/manager-storage.type';
import type { SettingsAccess, SettingsRuntime } from '../../domain/settings/type';

// The composition root installs services on the classic worker global object.
// Keep full service contracts here; consuming domains may depend on narrower ports.
export type WorkerHost = PrivacyShutdown & {
  privacyAdmission: PrivacyAdmission;
  globalSettingsAccess: SettingsAccess;
  managerStorage: ManagerStorage;
  orchestratorAccess: OrchestratorAccess;
  smartJournalStorage: SmartJournalStorage;
};

// One native runtime implements all five registered protocols.
export type WorkerPlatform = {
  runtime: PrivacyAdmissionRuntime &
    PrivacyConsentRuntime &
    SettingsRuntime &
    ManagerStorageRuntime &
    OrchestratorMessageRuntime;
  storage: {
    local: {
      get: (keys: string | string[]) => Promise<Record<string, unknown>>;
      set: (values: Record<string, unknown>) => Promise<unknown>;
      remove: (keys: string | string[]) => Promise<unknown>;
    };
  };
};
