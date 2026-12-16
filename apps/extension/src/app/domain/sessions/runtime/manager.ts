import { ToolAlarms } from '../../../../core/platform/tool/alarms';
import { ToolLocking } from '../../../../core/platform/tool/locking';
import { ToolMessaging } from '../../../../core/platform/tool/messaging';
import { ToolPermissions } from '../../../../core/platform/tool/permissions';
import { ToolStorage } from '../../../../core/platform/tool/storage';
import { ToolTabs } from '../../../../core/platform/tool/tabs';
import { injectChatContent } from '../../chat/runtime/content-script';
import { createChatRuntimeService } from '../../chat/runtime/service';
import { createProfileService } from '../../profile/service';
import { createManagerCommands } from '../api/manager-commands';
import { managerConfig } from '../model';
import { createSessionStateRepository } from '../repository/session-state';
import { createSessionService } from '../service';
import { createManagerLifecycle } from './lifecycle';
import { createQueueExecutionService } from './queue-execution';
import { createManagerQueueScheduler } from './queue-scheduler';
import type { ManagerCommand } from '../api/manager-commands.type';
import type { ManagerPreferences } from '../type';
import type { ManagerLifecycle } from './lifecycle.type';
import type { ManagerHost, ManagerPlatform } from './manager.type';
import type { QueueExecution } from './queue-execution.type';
import type { QueueScheduler } from './queue-scheduler.type';

// Only the manager's narrow native worker port is required at this entry.
declare const chrome: ManagerPlatform;

// Independent serialization: never hold the lease mutex while messaging a controller.
(() => {
  // Native worker ports and bootstrap globals are the composition boundary.
  const platform = chrome;
  const host = globalThis as typeof globalThis & ManagerHost;
  const serial = ToolLocking.createSerialExecutor();
  const repository = createSessionStateRepository(ToolStorage.createSessionRecord('manager'));
  const messaging = ToolMessaging.create(platform);
  const tabTool = ToolTabs.create(platform);
  const permissionTool = ToolPermissions.create(platform);
  const alarmTool = ToolAlarms.create(platform);
  const scheduler: QueueScheduler = createManagerQueueScheduler({
    alarmTool,
    getConfig: async () => managerConfig((await host.managerStorage.get()).managerConfig),
    isStopping: () => lifecycle.isStopping(),
    authorize: () => host.privacyAdmission.authorize(),
    onDue: () => serial(execution.pump).catch(() => {}),
  });
  const chatRuntime = createChatRuntimeService({
    tabTool,
    messaging,
    inject: (id) => injectChatContent(platform, id),
  });
  const profiles = createProfileService({
    target: chatRuntime.requireRoute,
    preferences,
    persist: (changes) => host.managerStorage.set(changes),
  });
  const sessions = createSessionService({
    repository,
    preferences,
    persist: (changes) => host.managerStorage.set(changes),
    profiles,
    admission: { capture: () => host.privacyAdmission.capture() },
    tabTool,
    scheduler,
    isStopping: () => lifecycle.isStopping(),
  });
  const execution: QueueExecution = createQueueExecutionService({
    repository,
    preferences,
    profiles,
    sessions,
    scheduler,
    chatRuntime,
    permissionTool,
    admission: {
      capture: () => host.privacyAdmission.capture(),
      authorize: (revision) => host.privacyAdmission.authorize(revision),
    },
    isStopping: () => lifecycle.isStopping(),
  });
  const commands = createManagerCommands({
    repository,
    preferences,
    readData: () => host.managerStorage.get(),
    persist: (changes) => host.managerStorage.set(changes),
    admission: {
      capture: () => host.privacyAdmission.capture(),
      authorize: (revision) => host.privacyAdmission.authorize(revision),
    },
    isStopping: () => lifecycle.isStopping(),
    profiles,
    sessions,
    execution,
    scheduler,
    chatRuntime,
    tabTool,
    permissionTool,
  });
  const lifecycle: ManagerLifecycle = createManagerLifecycle({
    repository,
    serial,
    admission: { authorize: () => host.privacyAdmission.authorize() },
    sessions,
    scheduler,
    chatRuntime,
  });
  async function preferences(): Promise<ManagerPreferences> {
    const data = await host.managerStorage.get();
    const { settings } = await host.globalSettingsAccess.get();
    return {
      config: managerConfig(data.managerConfig),
      settings,
      profiles: data.chatProfiles || {},
      presets: data.savedProfiles || {},
      history: data.chatHistory || [],
    };
  }
  host.drainPrivacyManager = lifecycle.drain;
  host.resetPrivacyManager = lifecycle.reset;
  platform.runtime.onMessage.addListener((raw, sender, respond) => {
    const message = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const tabId = sender.tab?.id;
    if (
      message?.type === 'SESSION_REPORT' &&
      typeof tabId === 'number' &&
      tabId &&
      sender.frameId === 0
    ) {
      serial(async () => {
        await sessions.report(
          { privacyRevision: message.privacyRevision, snapshot: message.snapshot },
          { tab: { id: tabId }, documentLifecycle: sender.documentLifecycle },
        );
      }).then(
        () => respond({ ok: true }),
        () => respond({ ok: false }),
      );
      return true;
    }
    if (message?.type !== 'MANAGER' || !sender.url?.startsWith(platform.runtime.getURL(''))) return;
    // Sender/admission checks and operation-specific validation remain in place.
    // The candidate assertion is not a full validator of the incoming RPC.
    const candidate = message as unknown as ManagerCommand;
    serial(() => commands.execute(candidate)).then(respond, (error) => {
      const failure = error as { message?: unknown } | null | undefined;
      respond({ error: String(failure?.message || error) });
    });
    return true;
  });
  tabTool.onRemoved(lifecycle.remove);
  tabTool.onUpdated(lifecycle.onUpdated);
  permissionTool.onRemoved(lifecycle.onPermissionRemoved);
  alarmTool.onAlarm(scheduler.onAlarm);
})();
