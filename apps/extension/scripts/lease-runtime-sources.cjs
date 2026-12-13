'use strict';

// The production worker and the standalone Vault fixture use the same lease RPC runtime.
module.exports = [
  'src/core/platform/tool/locking/tool.js',
  'src/core/platform/tool/locking/index.js',
  'src/core/platform/tool/storage/adapters/chrome-session.adapter.js',
  'src/core/platform/tool/storage/tool.js',
  'src/core/platform/tool/storage/index.js',
  'src/core/platform/tool/messaging/adapters/chrome.adapter.js',
  'src/core/platform/tool/messaging/tool.js',
  'src/core/platform/tool/messaging/index.js',
  'src/core/platform/tool/tabs/adapters/chrome.adapter.js',
  'src/core/platform/tool/tabs/tool.js',
  'src/core/platform/tool/tabs/index.js',
  'src/app/domain/sessions/runtime/lease-context.js',
  'src/app/domain/privacy/runtime/stop-state.js',
  'src/app/domain/automation/smart/journal-rpc.js',
  'src/app/domain/sessions/runtime/lease-rpc.js',
  'src/app/domain/privacy/runtime/shutdown.js',
];
