'use strict';

// The transport must not retry an uncertain delivery or change an RPC payload.
/**
 * @param {import('./type').MessagingTool} adapter
 * @returns {import('./type').MessagingTool}
 */
function createMessagingTool(adapter) {
  return Object.freeze({
    sendRuntime: (message) => adapter.sendRuntime(message),
    sendTab: (...args) => adapter.sendTab(...args),
  });
}
