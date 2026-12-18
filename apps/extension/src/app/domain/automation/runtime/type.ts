import type { ChatContext, ChatGptAdapter, ChatRoute } from '../../../../core/integrations/chatgpt';
import type { JournalRequest, SmartJournal } from './smart-journal.type';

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
  smartConfirmationReaction: 'pause' | 'other_work';
  smartInputReaction: 'pause' | 'other_work';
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
  clearDraftBeforeSend: boolean;
  contextRecoveryEnabled: boolean;
  contextRecoveryChecks: number;
  automationRecoveryEnabled?: boolean;
  automationRecoveryChecks?: number;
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
  responseHistory?: number[];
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
      reason: 'continue' | 'recover' | 'clarify' | 'other_work';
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
  automationRecovery?: boolean;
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
  { kind: 'submit'; subject: SubmissionAttempt } | { kind: 'retry'; subject: RecoveryState }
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

// Checkpoints contain durable metadata only, never live DOM references.
// Older valid checkpoints may omit responseHistory and use defaulted settings.
export type SmartCheckpoint = {
  version: 1;
  route: string;
  turnKey: string;
  settings: Partial<AutomationSettings> & { automationMode: 'smart' };
  startedAt: number;
  deadlineAt: number | null;
  iterations: number;
  recoveryChecks: number;
  smartState: SmartState;
};

export type SetPhase = (phase: string, code: RunStateCode) => void;
export type StopRun = (why?: string, code?: StopCode) => void;
export type AddLog = (
  message: string,
  detail?: boolean,
  level?: 'debug' | 'info' | 'success' | 'warning' | 'error',
) => void;
export type SameTurn = (expected: ChatContext, current: ChatContext) => boolean;
export type SendContinuation = (
  ctx: ChatContext,
  message?: string,
  kind?: SubmissionAttempt['kind'],
) => void;

export type GenerationLifecycleOptions = {
  getRun: () => Pick<
    AutomationRunState,
    'mode' | 'settings' | 'iterations' | 'smartStartupPending'
  >;
  getSettings: () => AutomationSettings;
  sameTurn: SameTurn;
  canRecoverContext: (ctx: ChatContext) => boolean;
  readFinalResponse: ChatGptAdapter['readFinalResponse'];
  continuationStopReason: (
    response: string,
    settings: AutomationSettings,
    iterations: number,
  ) => string | null;
  matchesStop: (response: string, settings: AutomationSettings) => boolean;
  smartTaskStartPrompt: (guidance: string, settings: AutomationSettings) => string;
  continueSmart: (ctx: ChatContext, response: string, now: number) => void;
  send: SendContinuation;
  clock: () => void;
  schedule: (when: number) => void;
  setPhase: SetPhase;
  stop: StopRun;
  add: AddLog;
};

export type GenerationLifecycle = Readonly<{
  inspect: (ctx: ChatContext, now: number) => void;
  reconcile: (ctx: ChatContext, now: number) => boolean;
  confirmContinuation: () => void;
  generation: () => ChatContext | null;
  pending: () => PendingTurn | null;
  manual: () => ManualEvidence | null;
  setGeneration: (value: ChatContext | null) => void;
  setPending: (value: PendingTurn | null) => void;
  setManual: (value: ManualEvidence | null) => void;
  queueCompleted: (ctx: ChatContext, now: number) => void;
  takePending: () => PendingTurn | null;
  clearObserved: () => void;
  reset: () => void;
  hasWork: () => boolean;
  resetDelay: () => void;
}>;

type LeaseReply = { ok?: boolean; reason?: string };

export type RunLifecycleOptions<TStatus> = Pick<
  ChatGptAdapter,
  'context' | 'allowed' | 'draft' | 'blocked'
> & {
  run: AutomationRunState;
  defaults: AutomationSettings;
  smartTaskInitialState: () => SmartState;
  validateSettings: (value: unknown) => string | null;
  validSmartCheckpoint: (value: unknown) => value is SmartCheckpoint;
  isPrivacyHalted: () => boolean;
  getDraftLease: () => string | null;
  getHostname: () => string;
  createId: () => string;
  now: () => number;
  sameTurn: SameTurn;
  privacy: { check: () => Promise<boolean> };
  journalService: Pick<SmartJournal, 'reset' | 'clearing'>;
  durableSmartRoute: (ctx: ChatContext) => boolean;
  smartJournal: JournalRequest<'SMART_CHECKPOINT_TAKE' | 'SMART_ATTEMPT_CHECK'>;
  clearCheckpoint: () => Promise<boolean>;
  navigationService: { reset: () => void };
  generationService: Pick<
    GenerationLifecycle,
    'reset' | 'queueCompleted' | 'setPending' | 'hasWork' | 'resetDelay'
  >;
  recoveryService: {
    clear: () => void;
    setChecks: (value: number) => void;
    resume: (now: () => number, delay: number) => void;
  };
  submissionService: { current: () => SubmissionAttempt | null };
  releaseAttempt: () => void;
  cancelEffectCheck: () => void;
  timers: Pick<AutomationTimers, 'clearDeadline'>;
  armDeadline: () => void;
  timeExpired: () => boolean;
  clock: () => void;
  keyFor: (route: ChatRoute) => string;
  sendMessage: (message: {
    type: 'LOCK_ACQUIRE';
    key: string;
    token: string;
  }) => Promise<LeaseReply | null | undefined>;
  releaseLease: (token: string) => void;
  observe: (pageHide: () => void) => () => void;
  setPhase: SetPhase;
  log: { clear: () => void };
  add: AddLog;
  report: () => void;
  refresh: () => void;
  status: () => TStatus;
};

export type RunLifecycle<TStatus> = Readonly<{
  begin: (
    settings: Partial<AutomationSettings> | null | undefined,
    restoreId?: string | null,
  ) => Promise<TStatus>;
  stop: StopRun;
  pause: () => TStatus;
  resume: () => TStatus;
  holdSmart: (why: string) => void;
}>;

// The settings helpers accept partial profiles and apply the existing defaults.
export type SmartSettings = Partial<AutomationSettings>;

export type SmartDecisionOptions = {
  now: number;
  iterations: number;
  maxIterations: number;
  settings?: SmartSettings;
  response?: unknown;
};

export type SmartDecisionArgs =
  | [action: 'stop', reason: Extract<SmartDecision, { action: 'stop' }>['reason'], delay?: number]
  | [action: 'pause', reason: Extract<SmartDecision, { action: 'pause' }>['reason'], delay?: number]
  | [action: 'send', reason: Extract<SmartDecision, { action: 'send' }>['reason'], delay?: number]
  | [action: 'wait', reason: 'waiting', delay?: number];

export type SmartStatusReader = (
  turn: HTMLElement,
  response: string,
  settings: SmartSettings,
) => SmartStatus;

export type SmartContinuationOptions = {
  getState: () => {
    pending: PendingTurn | null;
    settings: AutomationSettings;
    smartState: SmartState;
    iterations: number;
  };
  recordWaiting: (waiting: Pick<SmartState, 'waitingSince' | 'waitChecks'>) => void;
  readStatus: SmartStatusReader;
  decide: (status: SmartStatus, state: SmartState, options: SmartDecisionOptions) => SmartDecision;
  marker: (status: SmartMarker, settings: SmartSettings) => string;
  continuationPrompt: (status: SmartStatus, settings: SmartSettings) => string | null;
  add: AddLog;
  stop: StopRun;
  holdSmart: (why: string) => void;
  setPhase: SetPhase;
  schedule: (when: number) => void;
  send: SendContinuation;
};

export type SmartContinuation = Readonly<{
  inspect: (ctx: ChatContext, response: string, now: number) => void;
  recordManualExit: (ctx: ChatContext, response: string, now: number) => void;
}>;
