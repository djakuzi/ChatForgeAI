import type { AlarmsPlatform } from '../../../../core/platform/tool/alarms/type';
import type { RuntimePort, TabMessagePort } from '../../../../core/platform/tool/messaging/type';
import type { PermissionsPlatform } from '../../../../core/platform/tool/permissions/type';
import type { TabsPlatform } from '../../../../core/platform/tool/tabs/type';
import type { AutomationSettings } from '../../automation/runtime/type';
import type { ChatScriptingPlatform, NativeChatTab } from '../../chat/runtime/type';
import type { ManagerCommandResult } from '../api/manager-commands.type';
import type { ManagerStorage } from '../repository/manager-storage.type';
import type { ManagerMessageRuntime } from '../type';
import type { ManagerLifecycle, ManagerTabChange } from './lifecycle.type';

export type ManagerWorkerReply = ManagerCommandResult | { ok: boolean } | { error: string };

export type ManagerPlatform = TabsPlatform<
  NativeChatTab,
  { url: string },
  Record<string, unknown>,
  Record<string, unknown>,
  unknown,
  ManagerTabChange
> &
  AlarmsPlatform &
  PermissionsPlatform &
  ChatScriptingPlatform & {
    tabs: TabMessagePort;
    runtime: ManagerMessageRuntime<ManagerWorkerReply> & RuntimePort;
  };

// Worker bootstrap owns these services and installs them before use.
// The typed worker composition root installs the full service contracts.
export type ManagerHost = {
  managerStorage: ManagerStorage;
  privacyAdmission: {
    capture: () => Promise<number | null>;
    authorize: (revision?: number) => Promise<boolean>;
  };
  globalSettingsAccess: {
    get: () => Promise<{ settings: Partial<AutomationSettings> }>;
  };
  drainPrivacyManager: ManagerLifecycle['drain'];
  resetPrivacyManager: ManagerLifecycle['reset'];
};
