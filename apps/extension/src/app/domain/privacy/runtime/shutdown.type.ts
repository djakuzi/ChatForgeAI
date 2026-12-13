import type { OrchestratorAccess } from '../../orchestrator/api/orchestrator-access.type';
import type { ManagerHost } from '../../sessions/runtime/manager.type';

export type PrivacyShutdown = {
  stopPrivacyRuntime: () => Promise<boolean>;
  resetPrivacyRuntime: () => Promise<boolean>;
};

// Bootstrap installs these ports; its composition is checked separately.
export type PrivacyShutdownHost = PrivacyShutdown &
  Pick<ManagerHost, 'drainPrivacyManager' | 'resetPrivacyManager'> & {
    orchestratorAccess: Pick<OrchestratorAccess, 'stop' | 'reset'>;
  };
