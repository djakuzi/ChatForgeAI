import type { SerialExecutor } from '../../../../core/platform/tool/locking';
import type { PermissionScope } from '../../../../core/platform/tool/permissions';
import type { ChatRuntime } from '../../chat/runtime/type';
import type { SessionService, SessionStateRepository } from '../type';
import type { QueueScheduler } from './queue-scheduler.type';

export type ManagerTabChange = { status?: string; discarded?: boolean; url?: string };

export type ManagerLifecycleOptions = {
  repository: SessionStateRepository;
  serial: SerialExecutor;
  admission: { authorize: () => Promise<boolean> };
  sessions: Pick<SessionService, 'record'>;
  scheduler: Pick<QueueScheduler, 'arm' | 'cancel'>;
  chatRuntime: Pick<ChatRuntime, 'send'>;
};

export type ManagerLifecycle = Readonly<{
  isStopping: () => boolean;
  drain: () => Promise<number[]>;
  reset: () => Promise<boolean>;
  remove: (id: number) => void;
  onUpdated: (id: number, change: ManagerTabChange) => void;
  onPermissionRemoved: (permissions: PermissionScope) => void;
}>;
