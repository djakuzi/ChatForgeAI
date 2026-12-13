'use strict';

// Temporary classic-script source graph. The order is part of the runtime contract.
// Keep this catalog as the migration boundary until every entry has explicit imports.
const leaseRuntimeSources = require('./lease-runtime-sources.cjs');

const chatInjectionSources = [
  'src/core/platform/tool/scripting/index.ts',
  'src/app/domain/chat/runtime/content-script.ts',
];

const permissionSources = ['src/core/platform/tool/permissions/index.ts'];

const clipboardSources = ['src/core/platform/tool/clipboard/index.ts'];

const workerImports = [
  'settings.js',
  'session-model.js',
  'orchestrator-model.js',
  'orchestrator-store.js',
];

const views = ['popup', 'options', 'dashboard', 'orchestrator', 'privacy'];

const bundles = {
  'content.js': [
    'src/core/integrations/chatgpt/adapter.ts',
    'src/core/integrations/chatgpt/composer.ts',
    'src/core/integrations/chatgpt/observer.ts',
    'src/app/domain/automation/turn.ts',
    'src/app/domain/automation/policy.ts',
    'src/app/domain/automation/smart/protocol.ts',
    'src/app/domain/automation/smart/state-machine.ts',
    'src/core/platform/tool/messaging/index.ts',
    'src/app/domain/privacy/api/privacy-client.ts',
    'src/app/domain/automation/runtime/log.ts',
    'src/app/domain/automation/runtime/reporter.ts',
    'src/app/domain/automation/runtime/timers.ts',
    'src/app/domain/automation/runtime/effect-admission.ts',
    'src/app/domain/automation/runtime/smart-journal.ts',
    'src/app/domain/automation/runtime/smart-attempt.ts',
    'src/app/domain/automation/runtime/technical-recovery.ts',
    'src/app/domain/automation/runtime/smart-continuation.ts',
    'src/app/domain/automation/runtime/submission.ts',
    'src/app/domain/automation/runtime/navigation.ts',
    'src/app/domain/automation/runtime/manual-interaction.ts',
    'src/app/domain/automation/runtime/generation-lifecycle.ts',
    'src/app/domain/automation/runtime/run-lifecycle.ts',
    'src/app/domain/automation/runtime/orchestrator-bridge.ts',
    'src/app/domain/automation/runtime/controller-commands.ts',
    'src/app/domain/automation/runtime/controller-status.ts',
    'src/app/domain/automation/runtime/controller.ts',
  ],
  'background.js': [
    'src/app/domain/privacy/repository/privacy-consent.ts',
    'src/app/domain/privacy/runtime/privacy-lifecycle.ts',
    'src/app/domain/privacy/runtime/privacy-admission.ts',
    'src/app/domain/privacy/api/privacy-bridge.ts',
    'src/core/platform/storage/vault/vault-crypto.ts',
    'src/core/platform/storage/vault/vault-keys.ts',
    'src/core/platform/storage/vault/secure-storage.ts',
    'src/app/domain/settings/repository/settings-migration.ts',
    'src/app/domain/settings/api/settings-access.ts',
    'src/app/domain/sessions/repository/manager-storage.ts',
    'src/app/domain/automation/smart/repository/smart-journal-storage.ts',
    'src/app/domain/orchestrator/repository/orchestrator-records.ts',
    'src/app/domain/orchestrator/migration/orchestrator-legacy-source.ts',
    'src/app/domain/orchestrator/migration/orchestrator-migration.ts',
    'src/app/domain/orchestrator/migration/orchestrator-migration-checkpoint.ts',
    'src/app/domain/orchestrator/migration/orchestrator-migration-coordinator.ts',
    'src/app/domain/orchestrator/api/orchestrator-access.ts',
    'src/app/setup/worker/privacy-bootstrap.ts',
    ...leaseRuntimeSources,
    ...chatInjectionSources,
    ...permissionSources,
    'src/core/platform/tool/alarms/index.ts',
    'src/app/domain/sessions/summary.ts',
    'src/app/domain/sessions/runtime/queue-scheduler.ts',
    'src/app/domain/profile/service.ts',
    'src/app/domain/sessions/repository/session-state.ts',
    'src/app/domain/sessions/service.ts',
    'src/app/domain/chat/runtime/service.ts',
    'src/app/domain/sessions/runtime/queue-execution.ts',
    'src/app/domain/sessions/api/manager-commands.ts',
    'src/app/domain/sessions/runtime/lifecycle.ts',
    'src/app/domain/sessions/runtime/manager.ts',
  ],
  'privacy-page.js': [
    'src/core/platform/tool/messaging/index.ts',
    'src/app/domain/privacy/api/privacy-client.ts',
    'src/app/privacy/page-gate.ts',
  ],
  'session-model.js': ['src/app/domain/sessions/model.ts'],
  'orchestrator-model.js': [
    'src/app/domain/orchestrator/release-model.ts',
    'src/app/domain/orchestrator/model.ts',
  ],
  'orchestrator-store.js': [
    'src/core/integrations/github/client.ts',
    'src/app/domain/orchestrator/api/github-verification.ts',
    'src/app/domain/orchestrator/repository/business-api.ts',
    'src/app/domain/orchestrator/repository/orchestrator.ts',
  ],
  'theme.js': ['src/app/theme.ts'],
  'view.js': ['src/app/popup/view.ts'],
  'settings.js': [
    'src/app/domain/settings/settings.ts',
    'src/app/domain/automation/smart/prompts.ts',
  ],
};

for (const view of views) {
  bundles[view + '.js'] = [
    ...(['dashboard', 'orchestrator'].includes(view) ? permissionSources : []),
    ...(['popup', 'orchestrator'].includes(view)
      ? [...chatInjectionSources, ...clipboardSources]
      : []),
    ...(view === 'orchestrator' ? ['src/app/orchestrator/migration-runner.ts'] : []),
    `src/app/${view}/${view}.${['privacy', 'popup', 'options'].includes(view) ? 'ts' : 'js'}`,
  ];
}

module.exports = { bundles, views, workerImports };
