import type { ChatContext, ChatRoute } from '../../../../core/integrations/chatgpt/type';
import type { AutomationRunState, SmartCheckpoint } from './type';

export type DurableChatContext = ChatContext & {
  route: ChatRoute & { id: string };
  id: string;
  thread: HTMLElement;
  key: string;
};

// Outgoing evidence is a candidate until the worker validates the checkpoint.
export type CheckpointState = Pick<
  AutomationRunState,
  'settings' | 'startedAt' | 'deadlineAt' | 'iterations' | 'smartState'
> & {
  recoveryChecks: number;
};

export type CheckpointCandidate = Pick<SmartCheckpoint, 'version' | 'route' | 'turnKey'> &
  CheckpointState;

export type JournalReply = {
  ok?: boolean;
  reason?: string;
  uncertain?: boolean;
  checkpoint?: unknown;
};

export type JournalRequestArgs =
  | [type: 'SMART_ATTEMPT_RESERVE', token: string | null, ctx: ChatContext, attemptId: string]
  | [
      type: 'SMART_ATTEMPT_CONFIRM',
      token: string | null,
      ctx: ChatContext,
      attemptId: string,
      extra: { checkpoint: CheckpointCandidate | null },
    ]
  | [
      type: 'SMART_ATTEMPT_CHECK',
      token: string,
      ctx: ChatContext,
      attemptId: null,
      extra: { discardCheckpoint: boolean },
    ]
  | [
      type: 'SMART_CHECKPOINT_TAKE',
      token: string,
      ctx: ChatContext,
      attemptId: null,
      extra: { expectedAttemptId: string; turnKey: string | null },
    ]
  | [
      type: 'SMART_CHECKPOINT_CLEAR',
      token: string,
      ctx: Pick<ChatContext, 'route'> & Partial<Pick<ChatContext, 'key'>>,
      attemptId: null,
      extra: { expectedAttemptId: string },
    ]
  | [
      type: 'SMART_ATTEMPT_REVIEW',
      token: string,
      ctx: ChatContext,
      attemptId: null,
      extra: { acknowledged: true; expectedAttemptId: string | null },
    ];

export type JournalOperation = JournalRequestArgs[0];

export type JournalRequest<T extends JournalOperation = JournalOperation> = (
  ...args: Extract<JournalRequestArgs, [T, ...unknown[]]>
) => Promise<JournalReply | null | undefined>;

// Internal serialized envelope. Only operation-specific request tuples may construct it.
export type JournalMessage = {
  type: JournalOperation;
  token: string | null;
  key: string;
  attemptId?: string;
  turnKey?: string | null;
  expectedAttemptId?: string | null;
  checkpoint?: CheckpointCandidate | null;
  discardCheckpoint?: boolean;
  acknowledged?: true;
};

export type SmartJournalOptions = {
  send: (message: JournalMessage) => Promise<JournalReply | null | undefined>;
  keyFor: (route: ChatRoute) => string;
  getToken: () => string | null;
  getRoute: () => ChatRoute | null;
};

export type SmartJournal = Readonly<{
  durableRoute: (ctx: ChatContext) => ctx is DurableChatContext;
  request: JournalRequest;
  clear: () => Promise<boolean>;
  reset: () => void;
  checkpointId: () => string | null;
  clearing: () => Promise<boolean> | null;
  setCheckpoint: (id: string | null) => void;
}>;
