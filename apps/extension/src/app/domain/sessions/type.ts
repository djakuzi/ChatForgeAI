import type { AutomationSettings, RunMode, RunStateCode } from '../automation/runtime/type';
import type { ReportedSessionSnapshot } from '../automation/runtime/controller-status.type';

export type ManagerConfig = { limit: number; stagger: number };

export type ManagerSession = Omit<
  ReportedSessionSnapshot,
  'stateCode' | 'stopCode' | 'restored'
> & {
  stateCode: RunStateCode | null;
  // Manager-generated stop reasons and legacy codes extend controller StopCode.
  stopCode: string | null;
};

export type QueuedSession = {
  id: number;
  route: string;
  settings: AutomationSettings;
  privacyRevision?: number;
};

export type ChatProfile = {
  name: string;
  settings: AutomationSettings | null;
  route: string;
};

export type SessionState = {
  sessions: Record<string, ManagerSession>;
  queue: QueuedSession[];
  nextAt: number;
  revision: number;
  tempProfiles?: Record<string, ChatProfile>;
};

export type RunHistoryCandidate = {
  attemptUncertain?: unknown;
  stateCode?: unknown;
  stopCode?: unknown;
  reason?: unknown;
  iterations?: unknown;
  recoveryChecks?: unknown;
  startedAt?: unknown;
  endedAt?: unknown;
};

export type RunOutcome = 'completed' | 'limit' | 'attention' | 'other';

export type ManagerPreferences = {
  config: ManagerConfig;
  settings: Partial<AutomationSettings>;
  profiles: Record<string, ChatProfile>;
  presets: Record<string, AutomationSettings>;
  history: ManagerSession[];
};

export type ManagerDataPatch = {
  managerConfig?: ManagerConfig;
  chatProfiles?: Record<string, ChatProfile>;
  savedProfiles?: Record<string, AutomationSettings>;
  chatHistory?: ManagerSession[];
};

export type ActiveRunMode = Exclude<RunMode, 'stopped'>;

export type SessionStateRepository = Readonly<{
  load: () => Promise<SessionState>;
  save: (state: SessionState) => Promise<void>;
}>;

export type SessionReportCandidate = {
  privacyRevision?: unknown;
  snapshot?: unknown;
};

export type SessionSender = {
  tab: { id: number };
  documentLifecycle?: string;
};

export type SessionServiceOptions = {
  repository: SessionStateRepository;
  preferences: () => Promise<Pick<ManagerPreferences, 'history'>>;
  persist: (changes: Pick<ManagerDataPatch, 'chatHistory'>) => Promise<unknown>;
  profiles: {
    promoteTemporary: (
      state: SessionState,
      id: string | number,
      previous: ManagerSession | undefined,
      next: ManagerSession,
    ) => Promise<void>;
  };
  admission: { capture: () => Promise<number | null> };
  tabTool: { get: (id: number) => Promise<{ url?: string }> };
  scheduler: { arm: (state: SessionState) => Promise<void> };
  isStopping: () => boolean;
};

export type SessionService = Readonly<{
  record: (state: SessionState, id: string | number, status: unknown) => Promise<boolean>;
  report: (message: SessionReportCandidate, sender: SessionSender) => Promise<void>;
}>;

// Shared structural worker message port; not a declaration of the whole Chrome API.
export type ManagerMessageSender = {
  id?: string;
  url?: string;
  frameId?: number;
  documentLifecycle?: string;
  tab?: { id?: number };
};

export type ManagerMessageRuntime<TReply> = {
  id: string;
  getURL: (path: string) => string;
  onMessage: {
    addListener: (
      listener: (
        message: unknown,
        sender: ManagerMessageSender,
        respond: (reply: TReply) => void,
      ) => true | undefined,
    ) => void;
  };
};
