import type { TabMessaging } from '../../../../core/platform/tool/messaging/type';
import type { ScriptingPlatform } from '../../../../core/platform/tool/scripting/type';
import type { ControllerCommand } from '../../automation/runtime/controller-commands.type';
import type { LogReadOptions } from '../../automation/runtime/log.type';

export type NativeChatTab = { id?: number; url?: string; title?: string; active?: boolean };
export type ManagedChatTab = { id: number; route: string; title: string };

export type ChatRuntimeOptions = {
  tabTool: {
    query: (query: { url: string }) => Promise<NativeChatTab[]>;
    get: (id: number) => Promise<NativeChatTab>;
  };
  messaging: TabMessaging;
  inject: (id: number) => Promise<unknown>;
};

export type ChatStartPayload = Omit<Extract<ControllerCommand, { type: 'START' }>, 'type'>;

// The manager only uses this subset of the content controller protocol.
export type ChatCommandArgs =
  | [type: 'START', extra: ChatStartPayload]
  | [type: 'PAUSE' | 'RESUME', extra?: { expectedRoute?: string }]
  | [type: 'STOP' | 'SESSION_STATUS', extra?: Record<string, never>]
  | [type: 'STATUS', extra?: LogReadOptions];

export type ChatRuntime = Readonly<{
  listTabs: () => Promise<ManagedChatTab[]>;
  requireRoute: (id: number, route: string) => Promise<NativeChatTab>;
  send: (id: number, ...args: ChatCommandArgs) => Promise<unknown>;
  connect: (id: number) => Promise<void>;
}>;

export type ChatScriptInjection = {
  target: { tabId: number };
  files: string[];
};

export type ChatScriptingPlatform = ScriptingPlatform<ChatScriptInjection, unknown>;
