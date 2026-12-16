import type {
  MessagingFactory,
  MessagingPlatform,
  MessagingTool,
  RuntimePort,
  TabMessagePort,
} from './type';

// Resolve each API only when used: a content script need not have chrome.tabs.
export function createChromeMessagingAdapter(api: MessagingPlatform): MessagingTool {
  return {
    sendRuntime(message) {
      return (api.runtime as RuntimePort).sendMessage(message);
    },
    sendTab(...args) {
      return (api.tabs as TabMessagePort).sendMessage(...args);
    },
  };
}

// Preserve RPC payloads, argument count, receiver and uncertain-delivery errors.
export function createMessagingTool(adapter: MessagingTool): MessagingTool {
  return Object.freeze({
    sendRuntime: (message: unknown) => adapter.sendRuntime(message),
    sendTab: (...args: Parameters<MessagingTool['sendTab']>) => adapter.sendTab(...args),
  });
}

export const ToolMessaging: MessagingFactory = Object.freeze({
  create: (api: MessagingPlatform) => createMessagingTool(createChromeMessagingAdapter(api)),
});

export type {
  RuntimeMessaging,
  TabMessaging,
  TabMessageOptions,
  MessagingTool,
  RuntimePort,
  TabMessagePort,
  MessagingPlatform,
  MessagingFactory,
} from './type';
