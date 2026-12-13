import type { ChatGptAdapter, ChatRoute } from '../../../../core/integrations/chatgpt/type';
import type {
  ControllerStatus,
  ControllerStatusResult,
  ReportedSessionSnapshot,
} from './controller-status.type';
import type { AutomationLog, LogReadOptions } from './log.type';
import type {
  ContentPrivacyPort,
  ContentRuntimePort,
  ContentSender,
  DraftLeaseState,
  DraftRequest,
  DraftResult,
} from './orchestrator-bridge.type';
import type { JournalReply, JournalRequest } from './smart-journal.type';
import type { AutomationRunState, RunLifecycle, SameTurn, StopRun } from './type';

// Declared outgoing commands are narrower than the untrusted incoming candidates.
export type ControllerCommand =
  | ({ type: 'STATUS' } & LogReadOptions)
  | { type: 'SESSION_STATUS' | 'STOP' | 'CLEAR_LOG' | 'PRIVACY_STOP' }
  | { type: 'LEASE_PING'; token: string }
  | { type: 'START'; settings: Partial<AutomationRunState['settings']>; expectedRoute?: string }
  | { type: 'PAUSE' | 'RESUME'; expectedRoute?: string }
  | { type: 'SMART_RESTORE'; expectedRoute: string; expectedAttemptId: string }
  | {
      type: 'SMART_REVIEW_ATTEMPT';
      expectedRoute: string;
      expectedAttemptId: string;
      acknowledged: true;
    }
  | { type: 'ORCHESTRATOR_PREPARE_DRAFT'; expectedRoute: string; prompt: string };

// The legacy receiver dispatches candidates and validates relevant fields at use.
// Do not treat this shape as proof of authorization or a validated command.
export type CommandCandidate = LogReadOptions &
  DraftRequest & {
    type?: string;
    token?: unknown;
    settings?: Partial<AutomationRunState['settings']> | null;
    expectedAttemptId?: unknown;
    acknowledged?: unknown;
  };

export type CommandReply =
  | ControllerStatusResult
  | ReportedSessionSnapshot
  | DraftResult
  | JournalReply
  | { alive: boolean }
  | { ok: false; mode: 'stopped'; rejected: true; reason: string }
  | (Omit<ControllerStatusResult, 'rejected'> & { rejected: true; reason: string })
  | null
  | undefined;

export type CommandRespond = (reply: CommandReply) => void;

export type ControllerCommandsOptions = Pick<ChatGptAdapter, 'context' | 'blocked' | 'path'> &
  Pick<RunLifecycle<ControllerStatusResult>, 'begin' | 'pause' | 'resume'> &
  ControllerStatus & {
    run: AutomationRunState;
    leaseState: DraftLeaseState;
    runtime: ContentRuntimePort;
    privacy: ContentPrivacyPort;
    isPrivacyHalted: () => boolean;
    createId: () => string;
    durableSmartRoute: (ctx: ReturnType<ChatGptAdapter['context']>) => boolean;
    sameTurn: SameTurn;
    keyFor: (route: ChatRoute) => string;
    smartJournal: JournalRequest<'SMART_ATTEMPT_REVIEW'>;
    releaseLease: (token: string) => void;
    prepareDraft: (message: DraftRequest) => Promise<DraftResult>;
    stop: StopRun;
    timeExpired: () => boolean;
    instanceId: string;
    getReportSequence: () => number;
    report: () => void;
    log: Pick<AutomationLog, 'clear'>;
  };

export type ControllerCommands = Readonly<{
  receive: (message: unknown, sender: ContentSender, respond: CommandRespond) => true | undefined;
}>;
