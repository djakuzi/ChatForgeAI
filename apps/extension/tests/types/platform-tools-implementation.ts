import { createAlarmsTool } from '../../src/core/platform/tool/alarms/index';
import { createClipboardTool } from '../../src/core/platform/tool/clipboard/index';
import { createTabsTool } from '../../src/core/platform/tool/tabs/index';
import { createScriptingTool } from '../../src/core/platform/tool/scripting/index';
import { createPermissionsTool } from '../../src/core/platform/tool/permissions/index';
import { createMessagingTool } from '../../src/core/platform/tool/messaging/index';
import { createStorageRecord } from '../../src/core/platform/tool/storage/index';
import { createSerialExecutor } from '../../src/core/platform/tool/locking/index';
import type { StorageAdapter } from '../../src/core/platform/tool/storage/type';
import type { MessagingTool } from '../../src/core/platform/tool/messaging/type';
import type { TabsTool } from '../../src/core/platform/tool/tabs/type';
import type { ScriptingTool } from '../../src/core/platform/tool/scripting/type';
import type { PermissionsTool } from '../../src/core/platform/tool/permissions/type';
import type { AlarmsAdapter } from '../../src/core/platform/tool/alarms/type';
import type { ClipboardTool } from '../../src/core/platform/tool/clipboard/type';

declare const storageAdapter: StorageAdapter;
declare const messagingAdapter: MessagingTool;
declare const tabsAdapter: TabsTool<
  { id: number },
  { active: boolean },
  { url: string },
  { active: boolean },
  { windowId: number },
  { status: string }
>;
declare const scriptingAdapter: ScriptingTool<{ files: string[] }, { frameId: number }[]>;
declare const permissionsAdapter: PermissionsTool;
declare const alarmsAdapter: AlarmsAdapter;
declare const clipboardAdapter: ClipboardTool;

export async function checkImplementations() {
  const execute = createSerialExecutor();
  const count: number = await execute(async () => 1);
  const record = createStorageRecord(storageAdapter, 'session');
  const value: unknown = await record.read();
  await record.write(value);
  const messaging = createMessagingTool(messagingAdapter);
  const reply: unknown = await messaging.sendRuntime({ type: 'STATUS' });
  const tabs = createTabsTool(tabsAdapter);
  const list = await tabs.query({ active: true });
  const scripting = createScriptingTool(scriptingAdapter);
  await scripting.executeScript({ files: ['content.js'] });
  await createPermissionsTool(permissionsAdapter).contains({ origins: [] });
  const alarms = createAlarmsTool(alarmsAdapter);
  await alarms.scheduleOnce('queue', 100);
  const clipboard = createClipboardTool(clipboardAdapter);
  await clipboard.writeText('text');
  // @ts-expect-error A raw reply is not a validated string.
  const unchecked: string = reply;
  // @ts-expect-error Storage keys are strings.
  createStorageRecord(storageAdapter, 1);
  // @ts-expect-error A tab identifier is numeric.
  tabs.get('1');
  // @ts-expect-error The alarm tool exposes one-shot scheduling only.
  alarms.scheduleRecurring('queue', 100);
  // @ts-expect-error Clipboard access is write-only.
  clipboard.readText();
  return { count, list, unchecked };
}
