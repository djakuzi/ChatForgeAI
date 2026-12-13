import type { OrchestratorProject, RecoveryAction, StoredOrchestratorTask } from '../model.type';
import type { GitHubRequest } from '../../../../core/integrations/github/type';

export type StoredOrchestratorProject = OrchestratorProject & { version?: number };

export type TaskSummary = Pick<
  StoredOrchestratorTask,
  'id' | 'projectId' | 'order' | 'createdAt' | 'state' | 'agentId' | 'step'
> & { title: string };

// A transaction exposes domain records, not the underlying storage mechanism.
// Adapters must preserve atomic writes and validate their persistence boundary.
export type OrchestratorReadTransaction = {
  projects: () => Promise<StoredOrchestratorProject[]>;
  project: (id: string) => Promise<StoredOrchestratorProject | undefined>;
  task: (id: string) => Promise<StoredOrchestratorTask | undefined>;
  summaries: (projectId: string) => Promise<TaskSummary[]>;
};

export type OrchestratorWriteTransaction = OrchestratorReadTransaction & {
  putProject: (project: StoredOrchestratorProject) => Promise<unknown>;
  putTask: (task: StoredOrchestratorTask) => Promise<unknown>;
  removeTask: (id: string, projectId: string) => Promise<unknown>;
  removeProject: (id: string) => Promise<unknown>;
};

export type OrchestratorTransactions = {
  read: <T>(action: (tx: OrchestratorReadTransaction) => T | Promise<T>) => Promise<T>;
  write: <T>(action: (tx: OrchestratorWriteTransaction) => T | Promise<T>) => Promise<T>;
  close: () => void;
};

export type ProjectSaveCandidate = Record<string, unknown> & { confirmedMembership: true };

// Contract of the business API. Storage adapters are checked separately.
export type OrchestratorRepository = {
  close: () => void;
  projects: () => Promise<StoredOrchestratorProject[]>;
  tasks: (projectId: string) => Promise<TaskSummary[]>;
  task: (id: string) => Promise<StoredOrchestratorTask>;
  saveProject: (
    input: ProjectSaveCandidate,
    expectedVersion?: number | null,
  ) => Promise<StoredOrchestratorProject>;
  enqueue: (projectId: string, id: string, prompt: string) => Promise<string>;
  startNext: (projectId: string, resume?: boolean) => Promise<StoredOrchestratorTask | null>;
  checkPreflight: (id: string, step: number) => Promise<StoredOrchestratorTask>;
  claimAutoTurn: (id: string, step: number, token: string) => Promise<StoredOrchestratorTask>;
  finishAutoTurn: (id: string, token: string) => Promise<StoredOrchestratorTask>;
  accept: (id: string, raw: string, autoToken?: string | null) => Promise<StoredOrchestratorTask>;
  verify: (id: string, step: number, evidence: string) => Promise<StoredOrchestratorTask>;
  verifyGitHub: (id: string, step: number) => Promise<StoredOrchestratorTask>;
  recover: (
    id: string,
    step: number,
    action: RecoveryAction,
    reason: string,
  ) => Promise<StoredOrchestratorTask>;
  replaceSession: (
    id: string,
    step: number,
    chatUrl: string,
    confirmedMembership: true,
  ) => Promise<StoredOrchestratorTask>;
  cancel: (id: string, step: number, expectedState: string) => Promise<StoredOrchestratorTask>;
  removeTask: (id: string) => Promise<void>;
  removeProject: (id: string, expectedVersion: number) => Promise<void>;
};

export type OrchestratorBusinessOptions = OrchestratorTransactions & {
  checkExternal?: () => Promise<void>;
  request?: GitHubRequest;
};
