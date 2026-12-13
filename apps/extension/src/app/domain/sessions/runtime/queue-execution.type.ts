import type { PermissionsTool } from '../../../../core/platform/tool/permissions/type';
import type { AutomationSettings } from '../../automation/runtime/type';
import type {
  ManagerPreferences,
  SessionService,
  SessionState,
  SessionStateRepository,
} from '../type';
import type { QueueScheduler } from './queue-scheduler.type';

export type ManagedChatTab = { id: number; route: string; title: string };

// The actual Chat Runtime transport is checked in the next stage.
export type QueueChatRuntime = {
  listTabs: () => Promise<ManagedChatTab[]>;
  requireRoute: (id: number, route: string) => Promise<unknown>;
  connect: (id: number) => Promise<void>;
  send: (
    id: number,
    type: 'START',
    extra: { expectedRoute: string; settings: AutomationSettings },
  ) => Promise<unknown>;
};

export type QueueExecutionOptions = {
  repository: SessionStateRepository;
  preferences: () => Promise<ManagerPreferences>;
  profiles: {
    resolveSettings: (
      state: SessionState,
      prefs: ManagerPreferences,
      key: string,
    ) => AutomationSettings;
  };
  sessions: Pick<SessionService, 'record'>;
  scheduler: Pick<QueueScheduler, 'arm'>;
  chatRuntime: QueueChatRuntime;
  permissionTool: Pick<PermissionsTool, 'contains'>;
  admission: {
    capture: () => Promise<number | null>;
    authorize: (revision: number) => Promise<boolean>;
  };
  isStopping: () => boolean;
};

export type QueueExecution = Readonly<{
  enqueue: (
    state: SessionState,
    prefs: ManagerPreferences,
    ids: readonly number[] | null | undefined,
    revision: number,
  ) => Promise<void>;
  pump: () => Promise<void>;
}>;
