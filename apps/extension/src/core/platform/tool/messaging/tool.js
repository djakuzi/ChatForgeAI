'use strict';

// The transport must not retry an uncertain delivery or change an RPC payload.
function createMessagingTool(adapter) {
  return Object.freeze({
    sendRuntime: (message) => adapter.sendRuntime(message),
    sendTab: (...args) => adapter.sendTab(...args),
  });
}
