import type { PermissionsTool } from '../../../../core/platform/tool/permissions/type';
import type { AutomationSettings } from '../../automation/runtime/type';
import type { ChatRuntime } from '../../chat/runtime/type';
import type { ProfileService } from '../../profile/type';
import type {
  ManagerPreferences,
  SessionService,
  SessionState,
  SessionStateRepository,
} from '../type';
import type { QueueScheduler } from './queue-scheduler.type';

// Queue execution is deliberately limited to START even though the runtime supports more.
export type QueueChatRuntime = Pick<ChatRuntime, 'listTabs' | 'requireRoute' | 'connect'> & {
  send: (
    id: number,
    type: 'START',
    extra: { expectedRoute: string; settings: AutomationSettings },
  ) => Promise<unknown>;
};

export type QueueExecutionOptions = {
  repository: SessionStateRepository;
  preferences: () => Promise<ManagerPreferences>;
  profiles: Pick<ProfileService, 'resolveSettings'>;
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
