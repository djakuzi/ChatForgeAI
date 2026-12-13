import type {
  ChatContext,
  ChatGptAdapter,
  ChatGptComposer,
  ChatRoute,
} from '../../../../core/integrations/chatgpt/type';
import type { AutomationRunState, SameTurn } from './type';

export type DraftLeaseState = { token: string | null };

export type ContentPrivacyPort = {
  check: () => Promise<boolean>;
  halt: () => void;
};

export type ContentSender = { id?: string; url?: string; tab?: unknown };

export type LeaseResult = { ok?: boolean; reason?: string };

export type ContentRuntimePort = {
  id: string;
  getURL: (path: string) => string;
  getManifest: () => unknown;
  sendMessage: (message: {
    type: 'LOCK_ACQUIRE';
    key: string;
    token: string;
  }) => Promise<LeaseResult | null | undefined>;
};

// Candidate payload: the bridge still checks prompt, route, consent and lease.
export type DraftRequest = { prompt?: unknown; expectedRoute?: unknown };
export type DraftResult = { ok: boolean; reason?: string };
export type OrchestratorTurnResult =
  | { ok: true; response: string }
  | { ok: false; reason: string };

export type OrchestratorPort = {
  name: string;
  sender?: ContentSender;
  onDisconnect: { addListener: (listener: () => void) => void };
  onMessage: { addListener: (listener: (message: unknown) => void) => void };
  postMessage: (result: OrchestratorTurnResult) => void;
};

export type OrchestratorBridgeOptions = Pick<
  ChatGptAdapter,
  'context' | 'draft' | 'blocked' | 'interrupted' | 'all' | 'readFinalResponse'
> & {
  run: AutomationRunState;
  leaseState: DraftLeaseState;
  isPrivacyHalted: () => boolean;
  privacy: Pick<ContentPrivacyPort, 'check'>;
  runtime: ContentRuntimePort;
  getHostname: () => string;
  createId: () => string;
  now: () => number;
  sleep: () => Promise<unknown>;
  createAbort: () => AbortController;
  pageDocument: Pick<Document, 'addEventListener'>;
  pageWindow: Pick<Window, 'addEventListener'>;
  sameTurn: SameTurn;
  composer: ChatGptComposer;
  keyFor: (route: ChatRoute) => string;
  releaseLease: (token: string) => void;
  selectors: Pick<ChatGptAdapter['S'], 'editor' | 'send' | 'stop' | 'body'>;
};

export type ReadyDraftContext = ChatContext & { editor: HTMLElement };

export type OrchestratorBridge = Readonly<{
  prepareDraft: (message: DraftRequest) => Promise<DraftResult>;
  connectOrchestrator: (port: OrchestratorPort) => void;
}>;
