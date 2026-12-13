import type { ChatGptAdapter, DiagnosticCheck } from '../../../../core/integrations/chatgpt/type';
import type { AutomationLog, LogReadOptions, LogSnapshot } from './log.type';
import type { SubmissionService } from './submission.type';
import type { TechnicalRecoveryService } from './technical-recovery.type';
import type {
  AutomationRunState,
  AutomationSettings,
  AutomationTimers,
  GenerationLifecycle,
  SmartSettings,
  SmartStatus,
} from './type';

export type WaitingStatus = {
  dueAt: number;
  check: number;
  limit: number;
};

export type TechnicalRecoveryStatus = WaitingStatus & { reason: string };

// The worker receives only serializable session metadata, not diagnostic logs,
// DOM nodes, live attempts, tokens or the full settings object.
export type SessionSnapshot = Pick<
  AutomationRunState,
  | 'mode'
  | 'phase'
  | 'stateCode'
  | 'stopCode'
  | 'startedAt'
  | 'endedAt'
  | 'deadlineAt'
  | 'reason'
  | 'iterations'
  | 'attemptUncertain'
> & {
  nextActionAt: number | null;
  recoveryChecks: number;
  maxIterations: number;
  route: string;
  smartWaiting?: WaitingStatus;
  technicalRecovery?: TechnicalRecoveryStatus;
  smartHold?: boolean;
  canResume?: boolean;
  restored?: boolean;
};

export type ReportedSessionSnapshot = SessionSnapshot & {
  instanceId: string;
  reportSequence: number;
};

export type StatusSettings = Pick<
  AutomationSettings,
  | 'automationMode'
  | 'message'
  | 'delay'
  | 'stopWord'
  | 'maxRunMinutes'
  | 'smartCompletedMarker'
  | 'smartStrategy'
  | 'smartStartEnabled'
> & {
  smartContinuation?: string | null;
};

export type PublicControllerStatus = ReportedSessionSnapshot &
  LogSnapshot & {
    rejected?: never;
    currentTurnKey: string | null;
    canRestoreTurn: boolean;
    verified: boolean;
    checks: DiagnosticCheck[];
    settings: StatusSettings;
  };

export type RejectedControllerStatus = {
  mode: 'stopped';
  rejected: true;
  reason: string;
};

export type ControllerStatusResult = PublicControllerStatus | RejectedControllerStatus;

export type ControllerStatusOptions = Pick<ChatGptAdapter, 'path' | 'context' | 'checks'> & {
  run: AutomationRunState;
  generationService: Pick<GenerationLifecycle, 'pending' | 'hasWork'>;
  recoveryService: Pick<TechnicalRecoveryService, 'current' | 'checks'>;
  submissionService: Pick<SubmissionService, 'current'>;
  timers: Pick<AutomationTimers, 'scheduledAt'>;
  isPrivacyHalted: () => boolean;
  timeExpired: () => boolean;
  report: () => void;
  instanceId: string;
  getReportSequence: () => number;
  log: Pick<AutomationLog, 'snapshot'>;
  getPathname: () => string;
  smartTaskContinuationPrompt: (status: SmartStatus, settings: SmartSettings) => string | null;
};

export type ControllerStatus = Readonly<{
  snapshot: () => SessionSnapshot;
  status: (options?: LogReadOptions) => ControllerStatusResult;
}>;
