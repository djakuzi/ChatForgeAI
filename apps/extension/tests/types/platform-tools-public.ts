import { ToolAlarms } from '../../src/core/platform/tool/alarms/index';
import { ToolClipboard } from '../../src/core/platform/tool/clipboard/index';
import { ToolTabs } from '../../src/core/platform/tool/tabs/index';
import { ToolScripting } from '../../src/core/platform/tool/scripting/index';
import { ToolPermissions } from '../../src/core/platform/tool/permissions/index';
import { ToolMessaging } from '../../src/core/platform/tool/messaging/index';
import { ToolStorage } from '../../src/core/platform/tool/storage/index';
import { ToolLocking } from '../../src/core/platform/tool/locking/index';
import type { RuntimePort, TabMessagePort } from '../../src/core/platform/tool/messaging/index';
import type { TabsPlatform } from '../../src/core/platform/tool/tabs/index';
import type { ScriptingPlatform } from '../../src/core/platform/tool/scripting/index';
import type { PermissionsPlatform } from '../../src/core/platform/tool/permissions/index';
import type { AlarmsPlatform } from '../../src/core/platform/tool/alarms/index';
import type { ClipboardPlatform } from '../../src/core/platform/tool/clipboard/index';

declare const runtime: RuntimePort;
declare const tabPort: TabMessagePort;
declare const tabPlatform: TabsPlatform<
  { id: number },
  { active: boolean },
  { url: string },
  { active: boolean },
  { windowId: number },
  { status: string }
>;
declare const scripting: ScriptingPlatform<{ files: string[] }, { frameId: number }[]>;
declare const permissions: PermissionsPlatform;
declare const alarms: AlarmsPlatform;
declare const clipboard: ClipboardPlatform;

export async function checkPublicFactories() {
  const count: number = await ToolLocking.createSerialExecutor()(() => 1);
  const record = ToolStorage.createSessionRecord('session');
  const value: unknown = await record.read();
  const runtimeOnly = ToolMessaging.create({ runtime });
  const tabsOnly = ToolMessaging.create({ tabs: tabPort });
  const both = ToolMessaging.create({ runtime, tabs: tabPort });
  await both.sendRuntime({ type: 'STATUS' });
  await both.sendTab(7, {});
  const tabs = ToolTabs.create(tabPlatform);
  const list: { id: number }[] = await tabs.query({ active: true });
  const dispose = tabs.onUpdated((_id, change, tab) => {
    const status: string = change.status;
    const id: number = tab.id;
    return { status, id };
  });
  dispose();
  await ToolScripting.create(scripting).executeScript({ files: ['content.js'] });
  await ToolPermissions.create(permissions).contains({ origins: [] });
  await ToolAlarms.create(alarms).scheduleOnce('queue', 100);
  await ToolClipboard.create(clipboard).writeText('text');
  // @ts-expect-error Runtime-only contexts cannot send tab messages.
  runtimeOnly.sendTab(7, {});
  // @ts-expect-error Tab-only contexts cannot send runtime messages.
  tabsOnly.sendRuntime({});
  // @ts-expect-error A platform must provide at least one messaging port.
  ToolMessaging.create({});
  // @ts-expect-error The native tab query retains its input type.
  tabs.query({ active: 'true' });
  // @ts-expect-error Clipboard access is write-only.
  ToolClipboard.create(clipboard).readText();
  return { count, value, list };
}
