import type {
  ChatGptAdapter,
  ChatRoute,
  ChatSelectors,
} from '../../../../core/integrations/chatgpt/type';
import type {
  AddLog,
  AutomationRunState,
  CreationEvidence,
  ManualEvidence,
  SetPhase,
  StopRun,
  SubmissionAttempt,
} from './type';

export type NavigationState = Pick<AutomationRunState, 'token' | 'route' | 'creation'> & {
  manual: ManualEvidence | null;
};

export type NavigationOptions = {
  getState: () => NavigationState;
  getTime: () => number;
  getArea: () => ParentNode;
  getAttempt: () => SubmissionAttempt | null;
  isCurrent: (token: string) => boolean;
  all: ChatGptAdapter['all'];
  selectors: Pick<ChatSelectors, 'thread' | 'form' | 'map'>;
  cancelEffectCheck: () => void;
  prepareMove: (next: ChatRoute, creation: CreationEvidence, localId: string | null) => void;
  bindPath: (path: string) => void;
  keyFor: (route: ChatRoute) => string;
  send: (message: {
    type: 'LOCK_MOVE';
    key: string;
    token: string;
  }) => Promise<{ ok?: boolean; reason?: string } | null | undefined>;
  releaseLease: (token: string) => void;
  setPhase: SetPhase;
  schedule: (when: number) => void;
  stop: StopRun;
  add: AddLog;
  refresh: () => void;
};

export type NavigationService = Readonly<{
  moveRoute: (next: ChatRoute) => Promise<void>;
  isMoving: () => boolean;
  reset: () => void;
}>;
