import type { SerialExecutor } from '../../src/core/platform/tool/locking/index';
import type { StorageRecord } from '../../src/core/platform/tool/storage/index';
import type { RuntimeMessaging, TabMessaging } from '../../src/core/platform/tool/messaging/index';
import type { TabsTool } from '../../src/core/platform/tool/tabs/index';
import type { ScriptingTool } from '../../src/core/platform/tool/scripting/index';
import type { PermissionsTool } from '../../src/core/platform/tool/permissions/index';
import type { AlarmsTool } from '../../src/core/platform/tool/alarms/index';
import type { ClipboardTool } from '../../src/core/platform/tool/clipboard/index';

declare const execute: SerialExecutor;
declare const record: StorageRecord;
declare const runtime: RuntimeMessaging;
declare const tabMessaging: TabMessaging;
declare const tabs: TabsTool<
  { id: number },
  { active: boolean },
  { url: string },
  { active: boolean },
  { windowId: number },
  { status: string }
>;
declare const scripting: ScriptingTool<{ files: string[] }, { frameId: number }[]>;
declare const permissions: PermissionsTool;
declare const alarms: AlarmsTool;
declare const clipboard: ClipboardTool;

export async function examples() {
  const count: number = await execute(async () => 1);
  const value: unknown = await record.read();
  const reply: unknown = await runtime.sendRuntime({ type: 'STATUS' });
  await record.write(value);
  await tabMessaging.sendTab(7, { type: 'STATUS' }, { frameId: 0 });
  const list = await tabs.query({ active: true });
  const dispose = tabs.onUpdated((_id, change) => change.status);
  dispose();
  await scripting.executeScript({ files: ['content.js'] });
  await permissions.request({ origins: ['https://chatgpt.com/*'] });
  await alarms.scheduleOnce('queue', 100);
  await clipboard.writeText('text');
  // @ts-expect-error Runtime-only contexts cannot send tab messages.
  runtime.sendTab(7, {});
  // @ts-expect-error Raw replies require validation.
  const unchecked: string = reply;
  // @ts-expect-error The generic session record cannot select local storage.
  record.local;
  // @ts-expect-error No recurring alarm operation.
  alarms.scheduleRecurring('queue', 100);
  // @ts-expect-error Clipboard access is write-only.
  clipboard.readText();
  return { count, list, unchecked };
}
