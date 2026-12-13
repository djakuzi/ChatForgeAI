'use strict';

// Temporary classic-script source graph. The order is part of the runtime contract.
// Keep this catalog as the migration boundary until every entry has explicit imports.
const leaseRuntimeSources = require('./lease-runtime-sources.cjs');

const chatInjectionSources = [
  'src/core/platform/tool/scripting/adapters/chrome.adapter.js',
  'src/core/platform/tool/scripting/tool.js',
  'src/core/platform/tool/scripting/index.js',
  'src/app/domain/chat/runtime/content-script.js',
];

const permissionSources = [
  'src/core/platform/tool/permissions/adapters/chrome.adapter.js',
  'src/core/platform/tool/permissions/tool.js',
  'src/core/platform/tool/permissions/index.js',
];

const clipboardSources = [
  'src/core/platform/tool/clipboard/adapters/web.adapter.js',
  'src/core/platform/tool/clipboard/tool.js',
  'src/core/platform/tool/clipboard/index.js',
];

const workerImports = [
  'settings.js',
  'session-model.js',
  'orchestrator-model.js',
  'orchestrator-store.js',
];

const views = ['popup', 'options', 'dashboard', 'orchestrator', 'privacy'];

const bundles = {
  'content.js': [
    'src/core/integrations/chatgpt/adapter.js',
    'src/core/integrations/chatgpt/composer.js',
    'src/core/integrations/chatgpt/observer.js',
    'src/app/domain/automation/turn.js',
    'src/app/domain/automation/policy.js',
    'src/app/domain/automation/smart/protocol.js',
    'src/app/domain/automation/smart/state-machine.js',
    'src/core/platform/tool/messaging/adapters/chrome.adapter.js',
    'src/core/platform/tool/messaging/tool.js',
    'src/core/platform/tool/messaging/index.js',
    'src/app/domain/privacy/api/privacy-client.js',
    'src/app/domain/automation/runtime/log.js',
    'src/app/domain/automation/runtime/reporter.js',
    'src/app/domain/automation/runtime/timers.js',
    'src/app/domain/automation/runtime/effect-admission.js',
    'src/app/domain/automation/runtime/smart-journal.js',
    'src/app/domain/automation/runtime/smart-attempt.js',
    'src/app/domain/automation/runtime/technical-recovery.js',
    'src/app/domain/automation/runtime/smart-continuation.js',
    'src/app/domain/automation/runtime/submission.js',
    'src/app/domain/automation/runtime/navigation.js',
    'src/app/domain/automation/runtime/manual-interaction.js',
    'src/app/domain/automation/runtime/generation-lifecycle.js',
    'src/app/domain/automation/runtime/run-lifecycle.js',
    'src/app/domain/automation/runtime/orchestrator-bridge.js',
    'src/app/domain/automation/runtime/controller-commands.js',
    'src/app/domain/automation/runtime/controller-status.js',
    'src/app/domain/automation/runtime/controller.js',
  ],
  'background.js': [
    'src/app/domain/privacy/repository/privacy-consent.js',
    'src/app/domain/privacy/runtime/privacy-lifecycle.js',
    'src/app/domain/privacy/runtime/privacy-admission.js',
    'src/app/domain/privacy/api/privacy-bridge.js',
    'src/core/platform/storage/vault/vault-crypto.js',
    'src/core/platform/storage/vault/vault-keys.js',
    'src/core/platform/storage/vault/secure-storage.js',
    'src/app/domain/settings/repository/settings-migration.js',
    'src/app/domain/settings/api/settings-access.js',
    'src/app/domain/sessions/repository/manager-storage.js',
    'src/app/domain/automation/smart/repository/smart-journal-storage.js',
    'src/app/domain/orchestrator/repository/orchestrator-records.js',
    'src/app/domain/orchestrator/migration/orchestrator-legacy-source.js',
    'src/app/domain/orchestrator/migration/orchestrator-migration.js',
    'src/app/domain/orchestrator/migration/orchestrator-migration-checkpoint.js',
    'src/app/domain/orchestrator/migration/orchestrator-migration-coordinator.js',
    'src/app/domain/orchestrator/api/orchestrator-access.js',
    'src/app/setup/worker/privacy-bootstrap.js',
    ...leaseRuntimeSources,
    ...chatInjectionSources,
    ...permissionSources,
    'src/core/platform/tool/alarms/adapters/chrome.adapter.js',
    'src/core/platform/tool/alarms/tool.js',
    'src/core/platform/tool/alarms/index.js',
    'src/app/domain/sessions/summary.js',
    'src/app/domain/sessions/runtime/queue-scheduler.js',
    'src/app/domain/profile/service.js',
    'src/app/domain/sessions/repository/session-state.js',
    'src/app/domain/sessions/service.js',
    'src/app/domain/chat/runtime/service.js',
    'src/app/domain/sessions/runtime/queue-execution.js',
    'src/app/domain/sessions/api/manager-commands.js',
    'src/app/domain/sessions/runtime/lifecycle.js',
    'src/app/domain/sessions/runtime/manager.js',
  ],
  'privacy-page.js': [
    'src/core/platform/tool/messaging/adapters/chrome.adapter.js',
    'src/core/platform/tool/messaging/tool.js',
    'src/core/platform/tool/messaging/index.js',
    'src/app/domain/privacy/api/privacy-client.js',
    'src/app/privacy/page-gate.js',
  ],
  'session-model.js': ['src/app/domain/sessions/model.js'],
  'orchestrator-model.js': [
    'src/app/domain/orchestrator/release-model.js',
    'src/app/domain/orchestrator/model.js',
  ],
  'orchestrator-store.js': [
    'src/core/integrations/github/client.js',
    'src/app/domain/orchestrator/api/github-verification.js',
    'src/app/domain/orchestrator/repository/business-api.js',
    'src/app/domain/orchestrator/repository/orchestrator.js',
  ],
  'theme.js': ['src/app/theme.js'],
  'view.js': ['src/app/popup/view.js'],
  'settings.js': [
    'src/app/domain/settings/settings.js',
    'src/app/domain/automation/smart/prompts.js',
  ],
};

for (const view of views) {
  bundles[view + '.js'] = [
    ...(['dashboard', 'orchestrator'].includes(view) ? permissionSources : []),
    ...(['popup', 'orchestrator'].includes(view)
      ? [...chatInjectionSources, ...clipboardSources]
      : []),
    ...(view === 'orchestrator' ? ['src/app/orchestrator/migration-runner.js'] : []),
    `src/app/${view}/${view}.js`,
  ];
}

module.exports = { bundles, views, workerImports };
