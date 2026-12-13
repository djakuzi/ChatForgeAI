import type { PermissionsTool } from '../../../../core/platform/tool/permissions/type';
import type { ChatRuntime, ManagedChatTab, NativeChatTab } from '../../chat/runtime/type';
import type {
  ChatProfileRequest,
  ForgetProfileRequest,
  PresetRequest,
  ProfileService,
} from '../../profile/type';
import type { QueueExecution } from '../runtime/queue-execution.type';
import type { QueueScheduler } from '../runtime/queue-scheduler.type';
import type {
  ManagerDataPatch,
  ManagerPreferences,
  SessionService,
  SessionState,
  SessionStateRepository,
} from '../type';

// Commands from the admitted UI; the worker sender boundary is typed separately.
export type ManagerCommand = {
  privacyRevision?: number | null;
} & (
  | { action: 'LIST' | 'CLEAR_HISTORY' }
  | { action: 'STOP_ALL' }
  | { action: 'CONFIG'; config?: unknown }
  | ({ action: 'PROFILE' } & ChatProfileRequest)
  | ({ action: 'FORGET' } & ForgetProfileRequest)
  | ({ action: 'PRESET' } & PresetRequest)
  | { action: 'START' | 'PAUSE' | 'RESUME' | 'STOP'; ids?: readonly number[] | null }
  | { action: 'LOG'; id: number; route: string }
);

export type ManagerListResult = ManagerPreferences & SessionState & { tabs: ManagedChatTab[] };

// Logs are transported unchanged, bounded in size, not validated as LogEntry here.
export type ManagerCommandResult = ManagerListResult | { ok: true } | { logs: unknown[] };

export type ManagerCommandsOptions = {
  repository: SessionStateRepository;
  preferences: () => Promise<ManagerPreferences>;
  readData: () => Promise<Pick<ManagerDataPatch, 'chatHistory'>>;
  persist: (changes: ManagerDataPatch) => Promise<unknown>;
  admission: {
    capture: () => Promise<number | null>;
    authorize: (revision: number) => Promise<boolean>;
  };
  isStopping: () => boolean;
  profiles: Pick<ProfileService, 'updateChat' | 'forget' | 'savePreset'>;
  sessions: Pick<SessionService, 'record'>;
  execution: Pick<QueueExecution, 'enqueue'>;
  scheduler: Pick<QueueScheduler, 'arm'>;
  chatRuntime: Pick<ChatRuntime, 'listTabs' | 'requireRoute' | 'send'>;
  tabTool: { get: (id: number) => Promise<NativeChatTab> };
  permissionTool: Pick<PermissionsTool, 'contains'>;
};

export type ManagerCommands = Readonly<{
  execute: (message: ManagerCommand) => Promise<ManagerCommandResult>;
}>;
