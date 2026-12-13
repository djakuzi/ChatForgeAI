import type { ChatContext, ChatRoute } from '../../../../core/integrations/chatgpt/type';

export type SmartMarker =
  | 'TASK_CONTINUE'
  | 'TASK_COMPLETED'
  | 'TASK_WAITING'
  | 'TASK_CONFIRMATION'
  | 'TASK_NEEDS_INPUT'
  | 'TASK_ERROR'
  | 'TASK_BLOCKED';

export type SmartStatus = SmartMarker | 'NO_STATUS' | 'DISABLED_SAFETY' | null;

// Settings after normalization and validation, not arbitrary incoming RPC data.
export type AutomationSettings = {
  smartDisabledMarkers: readonly SmartMarker[];
  smartContinueMarker: string;
  smartCompletedMarker: string;
  smartWaitingMarker: string;
  smartConfirmationMarker: string;
  smartInputMarker: string;
  smartErrorMarker: string;
  smartBlockedMarker: string;
  automationMode: 'classic' | 'smart';
  smartGuidance: string;
  smartStrategy: 'minimal' | 'contextual';
  smartMissingStatus: 'auto' | 'continue' | 'clarify' | 'pause';
  smartStartEnabled: boolean;
  smartStartTemplate: string;
  smartContinuePrompt: string;
  smartWaitPrompt: string;
  smartErrorPrompt: string;
  smartClarifyPrompt: string;
  smartWaitInitial: number;
  smartWaitMax: number;
  smartWaitChecks: number;
  smartWaitMinutes: number;
  smartErrorRetries: number;
  smartRecoveryEnabled: boolean;
  smartRecoveryChecks: number;
  smartRecoveryDelay: number;
  smartRecoveryBackoff: boolean;
  smartClarifications: number;
  message: string;
  delay: number;
  stopWord: string;
  maxIterations: number;
  maxRunMinutes: number;
  debug: boolean;
  caseSensitive: boolean;
  matchMode: 'contains' | 'equals';
  uiTimeout: number;
  logLimit: number;
  theme: 'light' | 'dark' | 'system';
};

export type RunMode = 'stopped' | 'starting' | 'running' | 'paused';

export type RunStateCode =
  | 'ready'
  | 'preparing'
  | 'sending'
  | 'generating'
  | 'awaiting'
  | 'delay'
  | 'waiting'
  | 'recovery'
  | 'paused'
  | 'attention'
  | 'completed'
  | 'limit'
  | 'stopped'
  | 'error';

export type StopCode =
  | 'completed'
  | 'blocked'
  | 'time_limit'
  | 'iteration_limit'
  | 'user_stop'
  | 'manual_stop'
  | 'navigation'
  | 'page_closed'
  | 'error';

export type SmartState = {
  waitingSince: number | null;
  waitChecks: number;
  errorRetries: number;
  clarifications: number;
  responseHistory: number[];
};

export type SmartDecision =
  | {
      action: 'stop';
      reason: 'completed' | 'blocked' | 'iteration_limit';
      delay: number;
      nextState: SmartState;
    }
  | {
      action: 'pause';
      reason:
        | 'confirmation'
        | 'input'
        | 'wait_limit'
        | 'retry_limit'
        | 'unknown_status'
        | 'response_loop'
        | 'disabled_safety';
      delay: number;
      nextState: SmartState;
    }
  | {
      action: 'send';
      reason: 'continue' | 'recover' | 'clarify';
      delay: number;
      nextState: SmartState;
    }
  | {
      action: 'wait';
      reason: 'waiting';
      delay: number;
      nextState: SmartState & { waitingSince: number };
    };

export type SmartPlan = {
  status: SmartStatus;
  response: string;
  decision: SmartDecision;
  dueAt: number;
};

export type PendingTurn = ChatContext & {
  text: string;
  readyAt: number | null;
  expires: number;
  smartPlan?: SmartPlan;
  smartWaitingSince?: number;
};

export type ManualEvidence = {
  path: string;
  key: string | null;
  expires: number;
  previous?: ReadonlySet<string | null>;
};

// Only manual submission evidence may establish a new chat's local identity.
export type CreationEvidence = ManualEvidence & { previous: ReadonlySet<string | null> };

export type AutomationRunState = {
  mode: RunMode;
  reason: string | null;
  phase: string;
  stateCode: RunStateCode;
  stopCode: StopCode | null;
  startedAt: number | null;
  endedAt: number | null;
  deadlineAt: number | null;
  iterations: number;
  settings: AutomationSettings;
  smartStartupPending: boolean;
  restoredTurn: ChatContext | null;
  smartState: SmartState;
  smartHold: boolean;
  token: string | null;
  route: ChatRoute | null;
  boundPath: string | null;
  unsubscribe: (() => void) | null;
  creation: CreationEvidence | null;
  verified: boolean;
  attemptUncertain: boolean;
};

export type SubmissionAttempt = ChatContext & {
  editor: HTMLElement;
  waiting: PendingTurn | null;
  message: string;
  kind: 'continuation' | 'smart-start' | 'smart-continue';
  attemptId: string;
  phase: 'editing' | 'submitted';
  expires: number;
  inserted: boolean;
  userEdited: boolean;
  reservationStarted?: boolean;
  reserved?: boolean;
  confirming?: boolean;
  confirmed?: boolean;
};

export type RecoveryState = {
  anchor: ChatContext;
  reason: string;
  check: number;
  dueAt: number;
  retrying: boolean;
};

export type TimerHandle = ReturnType<typeof setTimeout>;
export type TimerPorts = {
  setTimer: (callback: () => void, delay: number) => TimerHandle;
  clearTimer: (handle: TimerHandle | null) => void;
};

export type AutomationTimerOptions = TimerPorts & {
  now: () => number;
  getDeadline: () => number | null;
  isStopped: () => boolean;
  onExpire: () => void;
  onRefresh: () => void;
};

export type AutomationTimers = Readonly<{
  timeExpired: () => boolean;
  clearDeadline: () => void;
  armDeadline: () => void;
  clock: () => void;
  schedule: (when: number) => void;
  scheduledAt: () => number | null;
}>;

// The exact subject object is retained across admission; no DOM button is retained.
export type EffectRequest = (
  | { kind: 'submit'; subject: SubmissionAttempt }
  | { kind: 'retry'; subject: RecoveryState }
) & {
  token: string | null;
  timer: TimerHandle | null;
};

export type EffectAdmissionOptions = TimerPorts & {
  getToken: () => string | null;
  getTimeout: () => number;
  check: () => Promise<boolean>;
  halt: () => void;
  isCurrent: (request: EffectRequest) => boolean;
  onPermit: (request: EffectRequest) => void;
};

export type EffectAdmission = Readonly<{
  cancel: () => void;
  authorize: {
    (kind: 'submit', subject: SubmissionAttempt): void;
    (kind: 'retry', subject: RecoveryState): void;
  };
}>;
