import type { ReleasePlan } from './release-model.type';
import type {
  BaselineVerification,
  PreflightVerification,
  ReleaseVerification,
} from './api/github-verification.type';

export type AgentKind = 'manager' | 'planner' | 'developer' | 'reviewer' | 'release' | 'custom';
export type TransitionStatus = 'COMPLETE' | 'APPROVED' | 'CHANGES_REQUIRED' | 'RELEASED';
export type AgentStatus = TransitionStatus | 'IN_PROGRESS' | 'RETRY' | 'CONTEXT_LIMIT' | 'BLOCKED';
export type ArtifactStatus = AgentStatus | 'RECOVERY';

export type WorkflowTemplate = {
  id: string;
  kind: AgentKind;
  name: string;
  prompt: string;
  transitions: Partial<Record<TransitionStatus, string | null>>;
};

export type WorkflowNode = WorkflowTemplate & { chatUrl: string };

export type OrchestratorLimits = {
  retries: number;
  reviews: number;
  iterations: number;
  rotations: number;
  steps: number;
};

export type OrchestratorProject = {
  id: string;
  name: string;
  projectRoute: string;
  context: string;
  githubRepo: string | null;
  githubWorkflows: string[];
  semver: boolean;
  limits: OrchestratorLimits;
  start: string;
  workflow: WorkflowNode[];
  queuePaused?: boolean;
};

export type TaskState =
  | 'queued'
  | 'running'
  | 'blocked'
  | 'awaiting_session'
  | 'awaiting_verification'
  | 'failed'
  | 'completed'
  | 'cancelled';

export type RecoveryAction = 'resume' | 'rotate' | 'reject_release';

export type TaskArtifact = {
  step: number;
  agentId: string;
  status: ArtifactStatus;
  output: string;
  source: 'agent' | 'operator';
  revision?: string;
  releaseTag?: string;
  releasePlan?: ReleasePlan;
};

export type ContextArtifact = TaskArtifact & { truncated: boolean; originalLength: number };

export type SessionHistoryEntry = { agentId: string; chatUrl: string };

// Domain tasks exist before the repository adds ordering and timestamps.
export type OrchestratorTask = {
  id: string;
  projectId: string;
  prompt: string;
  config: OrchestratorProject;
  state: TaskState;
  agentId: string;
  step: number;
  iterations: number;
  retries: number;
  reviews: number;
  rotations: number;
  revision: string | null;
  approvedRevision: string | null;
  releaseTag: string | null;
  releasePlan: ReleasePlan | null;
  artifacts: TaskArtifact[];
  sessionHistory: SessionHistoryEntry[];
  reason: string | null;
  baselineVerification?: BaselineVerification | null;
  preflightVerification?: PreflightVerification | null;
};

export type StoredOrchestratorTask = OrchestratorTask & {
  order: number;
  createdAt: number;
  updatedAt?: number;
  autoTurn?: { step: number; token: string; active: boolean; startedAt: number };
  verification?: ReleaseVerification | { method: 'manual'; evidence: string; at: number };
  verificationClaim?: { id: string; expiresAt: number } | null;
  verificationAttempts?: VerificationAttempt[];
};

// Only stable tab identity is used by the pure domain selectors.
export type OrchestratorTab = {
  id?: number;
  url?: string;
  pendingUrl?: string;
  active?: boolean;
  title?: string;
};

export type RotationCandidate = { url: string; title: string };

export type VerificationAttempt = {
  id: string;
  step: number;
  status: 'checking' | 'interrupted' | 'failed' | 'verified';
  startedAt: number;
  finishedAt?: number;
  message?: string | null;
};
