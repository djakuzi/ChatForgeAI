import type {
  ChatContext,
  ChatGptAdapter,
  ChatGptComposer,
} from '../../../../core/integrations/chatgpt/type';
import type {
  AddLog,
  AutomationSettings,
  EffectAdmission,
  EffectRequest,
  ManualEvidence,
  PendingTurn,
  SameTurn,
  SendContinuation,
  SetPhase,
  SmartStatusReader,
  StopRun,
  SubmissionAttempt,
} from './type';

export type SubmissionOptions = Pick<
  ChatGptAdapter,
  'context' | 'blocked' | 'draft' | 'text' | 'readFinalResponse' | 'all'
> & {
  getSettings: () => AutomationSettings;
  takePending: () => PendingTurn | null;
  isRunning: () => boolean;
  createId: () => string;
  now: () => number;
  defer: (callback: () => void) => void;
  sameTurn: SameTurn;
  readSmartTaskStatus: SmartStatusReader;
  sendSelector: string;
  composer: ChatGptComposer;
  durableSmartRoute: (ctx: ChatContext) => boolean;
  reserveSmart: (attempt: SubmissionAttempt) => void;
  confirmSmart: (attempt: SubmissionAttempt, ctx: ChatContext) => void;
  authorizeEffect: EffectAdmission['authorize'];
  recordSubmission: (attempt: SubmissionAttempt) => void;
  recordConfirmation: () => number;
  setManual: (value: ManualEvidence) => void;
  timeExpired: () => boolean;
  schedule: (when: number) => void;
  clock: () => void;
  setPhase: SetPhase;
  add: AddLog;
  holdSmart: (why: string) => void;
  stop: StopRun;
  refresh: () => void;
};

export type SubmissionService = Readonly<{
  send: SendContinuation;
  advance: (ctx: ChatContext, now: number, permit?: EffectRequest | null) => boolean;
  release: () => void;
  current: () => SubmissionAttempt | null;
}>;
