import type {
  ChatContext,
  ChatGptAdapter,
  ChatSelectors,
} from '../../../../core/integrations/chatgpt';
import type {
  AutomationRunState,
  ManualEvidence,
  PendingTurn,
  RecoveryState,
  StopRun,
  SubmissionAttempt,
} from './type';

export type ManualInteractionOptions = Pick<ChatGptAdapter, 'context' | 'all' | 'retryControl'> & {
  getState: () => Pick<AutomationRunState, 'token' | 'restoredTurn' | 'creation'> & {
    pending: PendingTurn | null;
  };
  getAttempt: () => SubmissionAttempt | null;
  getRecovery: () => RecoveryState | null;
  getTimeout: () => number;
  getDocument: () => ParentNode;
  now: () => number;
  isCurrent: (token: string | null) => boolean;
  selectors: Pick<ChatSelectors, 'thread' | 'editor' | 'form' | 'send' | 'stop'>;
  clearCheckpoint: () => Promise<boolean>;
  clearPending: (ctx: ChatContext) => void;
  setManual: (value: ManualEvidence) => void;
  cancelNavigationEvidence: () => void;
  clock: () => void;
  stop: StopRun;
};

export type ManualInteractionService = Readonly<{
  manualSubmit: (form: EventTarget | null) => void;
  formSubmit: (form: EventTarget | null) => void;
  click: (event: MouseEvent) => void;
  edit: (event: Event) => void;
}>;
