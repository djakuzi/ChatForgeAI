import type { RuntimePort } from '../../../../core/platform/tool/messaging/type';
import type { ControllerMessage } from '../../automation/runtime/controller.type';
import type { ManagerMessageRuntime } from '../type';
import type { ManagerHost, ManagerPlatform } from './manager.type';

export type LeaseCommand = Extract<
  ControllerMessage,
  { type: 'LOCK_ACQUIRE' | 'LOCK_MOVE' | 'LOCK_RELEASE' }
>;

export type Lease = {
  tabId: number;
  token: string;
  // Older session records may not have a revision.
  privacyRevision?: number;
};

export type LeaseTable = Record<string, Lease>;

export type LeaseReply = { ok: boolean; reason?: string };

export type LeasePlatform = Pick<ManagerPlatform, 'tabs'> & {
  runtime: ManagerMessageRuntime<LeaseReply> & RuntimePort;
};

export type LeaseHost = Pick<ManagerHost, 'privacyAdmission' | 'managerStorage'>;
