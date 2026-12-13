'use strict';

// Resolve each API only when used: a content script need not have chrome.tabs.
function createChromeMessagingAdapter(api) {
  return {
    sendRuntime(message) {
      return api.runtime.sendMessage(message);
    },
    sendTab(...args) {
      return api.tabs.sendMessage(...args);
    },
  };
}
