'use strict';

// Resolve each API only when used: a content script need not have chrome.tabs.
/**
 * @param {import('../type').MessagingPlatform} api
 * @returns {import('../type').MessagingTool}
 */
function createChromeMessagingAdapter(api) {
  return {
    sendRuntime(message) {
      const runtime = /** @type {import('../type').RuntimePort} */ (api.runtime);
      return runtime.sendMessage(message);
    },
    sendTab(...args) {
      const tabs = /** @type {import('../type').TabMessagePort} */ (api.tabs);
      return tabs.sendMessage(...args);
    },
  };
}
