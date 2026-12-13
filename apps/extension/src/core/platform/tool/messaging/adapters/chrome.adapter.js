'use strict';

// Resolve each API only when used: a content script need not have chrome.tabs.
/**
 * @param {import('../type').MessagingPlatform} api
 * @returns {import('../type').MessagingTool}
 */
function createChromeMessagingAdapter(api) {
  return {
    sendRuntime(message) {
      return (/** @type {import('../type').RuntimePort} */ (api.runtime)).sendMessage(message);
    },
    sendTab(...args) {
      return (/** @type {import('../type').TabMessagePort} */ (api.tabs)).sendMessage(...args);
    },
  };
}
