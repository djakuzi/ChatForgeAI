import type { ChatContext, ChatGptAdapter } from '../../../../core/integrations/chatgpt/type';
import type {
  AddLog,
  AutomationRunState,
  EffectAdmission,
  EffectRequest,
  PendingTurn,
  RecoveryState,
  SameTurn,
  SetPhase,
  StopRun,
  SubmissionAttempt,
} from './type';

export type RecoveryInput = Pick<
  AutomationRunState,
  'settings' | 'smartHold' | 'smartStartupPending' | 'mode' | 'iterations'
> & {
  attempt: SubmissionAttempt | null;
  generation: ChatContext | null;
  pending: PendingTurn | null;
};

export type RecoveryJournal = {
  durableRoute: (ctx: ChatContext) => boolean;
  checkpointId: () => string | null;
  clearing: () => Promise<boolean> | null;
  clear: () => Promise<boolean>;
};

export type TechnicalRecoveryOptions = Pick<
  ChatGptAdapter,
  'draft' | 'retryControl' | 'interrupted'
> & {
  getState: () => RecoveryInput;
  getToken: () => string | null;
  setGeneration: (ctx: ChatContext) => void;
  isOffline: () => boolean;
  journal: RecoveryJournal;
  sameTurn: SameTurn;
  authorizeEffect: EffectAdmission['authorize'];
  timeExpired: () => boolean;
  clock: () => void;
  schedule: (when: number) => void;
  setPhase: SetPhase;
  stop: StopRun;
  refresh: () => void;
  add: AddLog;
};

export type TechnicalRecoveryService = Readonly<{
  inspect: (
    ctx: ChatContext,
    now: number,
    barrier: string | null,
    permit?: EffectRequest | null,
  ) => boolean;
  current: () => RecoveryState | null;
  checks: () => number;
  clear: () => void;
  setChecks: (value: number) => void;
  resume: (now: () => number, delay: number) => void;
}>;
