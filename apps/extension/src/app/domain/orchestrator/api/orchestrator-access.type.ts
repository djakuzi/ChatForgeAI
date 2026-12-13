import type { OrchestratorRepository } from '../repository/orchestrator.type';

export type RepositoryOperation = Exclude<keyof OrchestratorRepository, 'close'>;
export type RepositoryCall = {
  [K in RepositoryOperation]: [operation: K, ...args: Parameters<OrchestratorRepository[K]>];
}[RepositoryOperation];

export type AccessOperation = RepositoryOperation | 'migrationAdvance';
export type OrchestratorAccessCall = RepositoryCall | [operation: 'migrationAdvance'];

export type MigrationStatus =
  | { phase: 'copying' | 'verifying' | 'cleaning'; ready: false }
  | { phase: 'ready'; ready: true };

export type OrchestratorAccessOptions = {
  admission: { authorize: (revision: number) => Promise<boolean> };
  openStore: (revision: number, signal: AbortSignal) => Promise<OrchestratorRepository>;
  advanceMigration?: (revision: number, signal: AbortSignal) => Promise<unknown>;
};

export type OrchestratorAccess = Readonly<{
  execute: (revision: unknown, operation: unknown, args: unknown) => Promise<unknown>;
  stop: () => boolean;
  reset: () => boolean;
}>;

export type OrchestratorDataRequest = {
  type: 'ORCHESTRATOR_DATA';
  privacyRevision: number;
} & {
  [K in OrchestratorAccessCall[0]]: {
    operation: K;
    args: Extract<OrchestratorAccessCall, [K, ...unknown[]]> extends [K, ...infer A] ? A : never;
  };
}[AccessOperation];

export type OrchestratorDataReply =
  | { ok: true; result: unknown }
  | {
      ok: false;
      reason: string;
      code?: 'migration_failed' | 'migration_quota' | 'migration_budget' | 'migration_blocked';
    };

export type OrchestratorSender = {
  id?: string;
  url?: string;
  frameId?: number;
  documentLifecycle?: string;
};

export type OrchestratorMessageRuntime = {
  id: string;
  getURL: (path: string) => string;
  onMessage: {
    addListener: (
      listener: (
        message: unknown,
        sender: OrchestratorSender,
        respond: (reply: OrchestratorDataReply) => void,
      ) => true | undefined,
    ) => void;
  };
};
