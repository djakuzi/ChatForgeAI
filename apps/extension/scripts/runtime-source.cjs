'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
// Transitional explicit bindings. Only registered modules and value imports can
// use this adapter. Full module graphs will use a dedicated bundling stage.
const moduleBindings = Object.freeze({
  'src/app/orchestrator/orchestrator.ts': Object.freeze([]),
  'src/app/dashboard/dashboard.ts': Object.freeze([]),
  'src/app/options/options.ts': Object.freeze([]),
  'src/app/popup/popup.ts': Object.freeze([]),
  'src/app/privacy/privacy.ts': Object.freeze([]),
  'src/app/popup/view.ts': 'createPopupView',
  'src/app/theme.ts': Object.freeze([
    'applyTheme',
    'uiNoticeHistory',
    'clearUiNoticeHistory',
    'resetUiFieldErrors',
    'showFieldError',
    'uiFieldError',
    'showUiNotice',
  ]),
  'src/app/privacy/page-gate.ts': Object.freeze([
    'createPrivacyPage',
    'requestGlobalSettings',
    'requestManagerData',
  ]),
  'src/app/orchestrator/migration-runner.ts': Object.freeze([
    'orchestratorMigrationFailure',
    'createOrchestratorMigrationRunner',
  ]),
  'src/core/platform/tool/locking/index.ts': 'ToolLocking',
  'src/core/platform/tool/storage/index.ts': 'ToolStorage',
  'src/core/platform/tool/messaging/index.ts': 'ToolMessaging',
  'src/core/platform/tool/tabs/index.ts': 'ToolTabs',
  'src/core/platform/tool/scripting/index.ts': 'ToolScripting',
  'src/core/platform/tool/permissions/index.ts': 'ToolPermissions',
  'src/core/platform/tool/alarms/index.ts': 'ToolAlarms',
  'src/core/platform/tool/clipboard/index.ts': 'ToolClipboard',
  'src/core/platform/storage/vault/vault-crypto.ts': 'createVaultCrypto',
  'src/core/platform/storage/vault/vault-keys.ts': 'createVaultKeyRepository',
  'src/core/platform/storage/vault/secure-storage.ts': 'createSecureStorage',
  'src/core/integrations/github/client.ts': 'createGitHubRepositoryClient',
  'src/app/domain/orchestrator/repository/orchestrator.ts': Object.freeze([
    'openOrchestratorStore',
    'orchestratorStoreApi',
    'protectedOrchestratorStoreApi',
  ]),
  'src/app/domain/orchestrator/repository/business-api.ts': Object.freeze([
    'orchestratorTerminal',
    'orchestratorSummary',
    'orchestratorBusinessApi',
  ]),
  'src/app/domain/orchestrator/api/github-verification.ts': Object.freeze([
    'orchestratorVerifyBaseline',
    'orchestratorVerifyPreflight',
    'orchestratorVerifyGitHub',
  ]),
  'src/core/integrations/chatgpt/adapter.ts': 'createChatGptAdapter',
  'src/core/integrations/chatgpt/composer.ts': 'createChatGptComposer',
  'src/core/integrations/chatgpt/observer.ts': 'observeChatGptPage',
  'src/app/domain/automation/turn.ts': 'sameTurn',
  'src/app/domain/automation/runtime/timers.ts': 'createAutomationTimers',
  'src/app/domain/automation/runtime/log.ts': 'createAutomationLog',
  'src/app/domain/automation/runtime/reporter.ts': 'createSessionReporter',
  'src/app/domain/automation/runtime/effect-admission.ts': 'createEffectAdmission',
  'src/app/domain/automation/runtime/submission.ts': 'createSubmissionService',
  'src/app/domain/automation/runtime/navigation.ts': 'createNavigationService',
  'src/app/domain/automation/runtime/technical-recovery.ts': 'createTechnicalRecoveryService',
  'src/app/domain/automation/runtime/generation-lifecycle.ts': 'createGenerationLifecycleService',
  'src/app/domain/automation/runtime/run-lifecycle.ts': Object.freeze([
    'createAutomationRunState',
    'createRunLifecycleService',
  ]),
  'src/app/domain/automation/runtime/manual-interaction.ts': 'createManualInteractionService',
  'src/app/domain/automation/runtime/controller-status.ts': 'createControllerStatus',
  'src/app/domain/automation/runtime/controller-commands.ts': 'createControllerCommands',
  // Side-effect entry: no classic global is exported.
  'src/app/domain/automation/runtime/controller.ts': Object.freeze([]),
  'src/app/domain/automation/runtime/orchestrator-bridge.ts': 'createOrchestratorBridgeService',
  'src/app/domain/privacy/api/privacy-client.ts': 'createPrivacyClient',
  'src/app/domain/automation/runtime/smart-journal.ts': 'createSmartJournalService',
  'src/app/domain/automation/runtime/smart-attempt.ts': 'createSmartAttemptService',
  'src/app/domain/automation/runtime/smart-continuation.ts': 'createSmartContinuationService',
  'src/app/domain/settings/settings.ts': Object.freeze([
    'SMART_TASK_MARKER_FIELDS',
    'smartMarker',
    'SMART_TASK_TEMPLATE_FIELDS',
    'SMART_TASK_VARIABLES',
    'DEFAULTS',
    'smartMissingPolicy',
    'renderSmartTemplate',
    'validateSmartTemplates',
    'invalidSmartMarker',
    'validateSettings',
    'matchesStop',
    'RUN_STATE_LABELS',
    'runStateLabel',
    'runDuration',
    'validSmartCheckpoint',
  ]),
  'src/app/domain/automation/policy.ts': 'continuationStopReason',
  'src/app/domain/automation/smart/protocol.ts': Object.freeze([
    'SMART_TASK_MARKERS',
    'parseSmartTaskStatus',
    'smartTaskHasMarker',
    'createSmartStatusReader',
  ]),
  'src/app/domain/automation/smart/prompts.ts': Object.freeze([
    'smartTaskStartPrompt',
    'smartTaskContinuationPrompt',
  ]),
  'src/app/domain/automation/smart/state-machine.ts': Object.freeze([
    'SMART_TASK_LIMITS',
    'smartTaskInitialState',
    'smartTaskDecision',
  ]),
  'src/app/domain/sessions/model.ts': Object.freeze([
    'chatRoute',
    'sessionKey',
    'activeMode',
    'managerConfig',
    'automationSettings',
    'queueCandidate',
    'runOutcome',
    'historyStats',
    'requireManagerStatusReply',
  ]),
  'src/app/domain/sessions/summary.ts': 'summarizeManagerSession',
  'src/app/domain/sessions/runtime/queue-scheduler.ts': 'createManagerQueueScheduler',
  'src/app/domain/sessions/runtime/queue-execution.ts': 'createQueueExecutionService',
  'src/app/domain/sessions/runtime/lifecycle.ts': 'createManagerLifecycle',
  'src/app/domain/sessions/runtime/manager.ts': Object.freeze([]),
  'src/app/setup/worker/privacy-bootstrap.ts': Object.freeze([]),
  'src/app/domain/sessions/runtime/lease-context.ts': Object.freeze([
    'leasePlatform',
    'serialized',
    'leaseStorage',
    'leaseMessaging',
    'leaseTabs',
    'locks',
    'isAlive',
  ]),
  'src/app/domain/sessions/runtime/lease-rpc.ts': Object.freeze([]),
  'src/app/domain/automation/smart/journal-rpc.ts': Object.freeze([
    'isSmartJournalRequest',
    'smartAttempt',
  ]),
  'src/app/domain/privacy/runtime/stop-state.ts': 'privacyStopState',
  'src/app/domain/privacy/repository/privacy-consent.ts': 'createPrivacyConsentRepository',
  'src/app/domain/privacy/runtime/privacy-lifecycle.ts': 'createPrivacyLifecycle',
  'src/app/domain/settings/repository/settings-migration.ts': 'createGlobalSettingsRepository',
  'src/app/domain/automation/smart/repository/smart-journal-storage.ts':
    'createSmartJournalStorage',
  'src/app/domain/orchestrator/repository/orchestrator-records.ts': 'createOrchestratorRecords',
  'src/app/domain/orchestrator/migration/orchestrator-legacy-source.ts':
    'createOrchestratorLegacySource',
  'src/app/domain/orchestrator/migration/orchestrator-migration.ts': 'createOrchestratorMigration',
  'src/app/domain/orchestrator/migration/orchestrator-migration-checkpoint.ts':
    'createOrchestratorMigrationCheckpoint',
  'src/app/domain/orchestrator/migration/orchestrator-migration-coordinator.ts':
    'createOrchestratorMigrationCoordinator',
  'src/app/domain/orchestrator/api/orchestrator-access.ts': Object.freeze([
    'createOrchestratorAccess',
    'registerOrchestratorMessages',
  ]),
  'src/app/domain/settings/api/settings-access.ts': Object.freeze([
    'createSettingsAccess',
    'registerSettingsMessages',
  ]),
  'src/app/domain/privacy/runtime/privacy-admission.ts': Object.freeze([
    'createPrivacyAdmission',
    'registerPrivacyAdmissionMessages',
  ]),
  'src/app/domain/privacy/api/privacy-bridge.ts': 'registerPrivacyConsentMessages',
  'src/app/domain/privacy/runtime/shutdown.ts': 'privacyStopAcknowledged',
  'src/app/domain/sessions/api/manager-commands.ts': 'createManagerCommands',
  'src/app/domain/sessions/repository/manager-storage.ts': Object.freeze([
    'createManagerStorage',
    'registerManagerStorageMessages',
  ]),
  'src/app/domain/profile/service.ts': 'createProfileService',
  'src/app/domain/chat/runtime/service.ts': 'createChatRuntimeService',
  'src/app/domain/chat/runtime/content-script.ts': 'injectChatContent',
  'src/app/domain/sessions/repository/session-state.ts': 'createSessionStateRepository',
  'src/app/domain/sessions/service.ts': 'createSessionService',
  'src/app/domain/orchestrator/model.ts': Object.freeze([
    'ORCHESTRATOR_LIMITS',
    'orchestratorText',
    'orchestratorDefaultWorkflow',
    'orchestratorProjectRoute',
    'orchestratorProjectKey',
    'orchestratorChat',
    'orchestratorFindTab',
    'orchestratorRotationCandidates',
    'orchestratorValidateFlow',
    'orchestratorIsAgentKind',
    'orchestratorIsAgentStatus',
    'orchestratorModelRecord',
    'orchestratorProject',
    'orchestratorTask',
    'orchestratorNext',
    'orchestratorStart',
    'orchestratorNode',
    'orchestratorNeedsPreflight',
    'orchestratorFail',
    'orchestratorApply',
    'orchestratorAccept',
    'orchestratorRecover',
    'orchestratorReplaceSession',
    'orchestratorContextArtifacts',
    'orchestratorPrompt',
    'orchestratorReport',
  ]),
  'src/app/domain/orchestrator/release-model.ts': Object.freeze([
    'orchestratorGitHubRepo',
    'orchestratorWorkflows',
    'orchestratorReleaseTag',
    'orchestratorIsReleaseBump',
    'orchestratorReleasePlan',
  ]),
});
// Bind explicit TS imports to the already-loaded classic shared module.
// Getters preserve lazy access for consumers and avoid duplicate Settings instances.
const classicImports = Object.freeze({
  'src/app/orchestrator/orchestrator.ts': {
    '../../core/platform/tool/clipboard': ['ToolClipboard'],
    '../../core/platform/tool/permissions': ['ToolPermissions'],
    '../domain/chat/runtime/content-script': ['injectChatContent'],
    '../domain/orchestrator/model': [
      'ORCHESTRATOR_LIMITS',
      'orchestratorDefaultWorkflow',
      'orchestratorFindTab',
      'orchestratorNeedsPreflight',
      'orchestratorNext',
      'orchestratorNode',
      'orchestratorPrompt',
      'orchestratorReport',
      'orchestratorRotationCandidates',
    ],
    '../domain/orchestrator/repository/business-api': ['orchestratorTerminal'],
    '../domain/orchestrator/repository/orchestrator': ['openOrchestratorStore'],
    '../privacy/page-gate': ['createPrivacyPage', 'requestGlobalSettings'],
    '../theme': [
      'applyTheme',
      'clearUiNoticeHistory',
      'resetUiFieldErrors',
      'showUiNotice',
      'uiFieldError',
    ],
    './migration-runner': ['createOrchestratorMigrationRunner', 'orchestratorMigrationFailure'],
  },
  'src/app/dashboard/dashboard.ts': {
    '../../core/platform/tool/permissions': ['ToolPermissions'],
    '../domain/automation/smart/prompts': ['smartTaskStartPrompt'],
    '../domain/sessions/model': [
      'activeMode',
      'automationSettings',
      'historyStats',
      'managerConfig',
      'runOutcome',
      'sessionKey',
    ],
    '../domain/settings/settings': [
      'DEFAULTS',
      'SMART_TASK_MARKER_FIELDS',
      'SMART_TASK_TEMPLATE_FIELDS',
      'runDuration',
      'runStateLabel',
      'validateSettings',
    ],
    '../privacy/page-gate': ['createPrivacyPage', 'requestManagerData'],
    '../theme': ['applyTheme', 'resetUiFieldErrors', 'showUiNotice'],
  },
  'src/app/options/options.ts': {
    '../domain/automation/smart/prompts': ['smartTaskStartPrompt'],
    '../domain/settings/settings': [
      'DEFAULTS',
      'SMART_TASK_MARKER_FIELDS',
      'SMART_TASK_TEMPLATE_FIELDS',
      'validateSettings',
    ],
    '../privacy/page-gate': ['createPrivacyPage', 'requestGlobalSettings'],
    '../theme': ['applyTheme', 'showUiNotice'],
  },
  'src/app/popup/popup.ts': {
    '../../core/platform/tool/clipboard': ['ToolClipboard'],
    '../domain/automation/smart/prompts': ['smartTaskContinuationPrompt', 'smartTaskStartPrompt'],
    '../domain/chat/runtime/content-script': ['injectChatContent'],
    '../domain/sessions/model': ['automationSettings', 'chatRoute', 'sessionKey'],
    '../domain/settings/settings': [
      'DEFAULTS',
      'SMART_TASK_MARKER_FIELDS',
      'SMART_TASK_TEMPLATE_FIELDS',
      'invalidSmartMarker',
      'smartMissingPolicy',
      'validSmartCheckpoint',
      'validateSettings',
    ],
    '../privacy/page-gate': ['createPrivacyPage', 'requestGlobalSettings', 'requestManagerData'],
    '../theme': ['applyTheme', 'resetUiFieldErrors', 'showFieldError'],
    './view': ['createPopupView'],
  },
  'src/app/popup/view.ts': {
    '../domain/automation/smart/prompts': ['smartTaskContinuationPrompt'],
    '../domain/settings/settings': ['runDuration', 'runStateLabel', 'validateSettings'],
  },
  'src/app/privacy/page-gate.ts': {
    '../../core/platform/tool/messaging': ['ToolMessaging'],
    '../domain/privacy/api/privacy-client': ['createPrivacyClient'],
  },
  'src/app/domain/orchestrator/repository/orchestrator.ts': {
    './business-api': ['orchestratorBusinessApi', 'orchestratorSummary'],
  },
  'src/app/domain/orchestrator/repository/business-api.ts': {
    '../api/github-verification': [
      'orchestratorVerifyBaseline',
      'orchestratorVerifyGitHub',
      'orchestratorVerifyPreflight',
    ],
    '../model': [
      'orchestratorAccept',
      'orchestratorChat',
      'orchestratorNeedsPreflight',
      'orchestratorNext',
      'orchestratorNode',
      'orchestratorProject',
      'orchestratorProjectKey',
      'orchestratorRecover',
      'orchestratorReplaceSession',
      'orchestratorStart',
      'orchestratorTask',
      'orchestratorText',
    ],
  },
  'src/app/domain/orchestrator/api/github-verification.ts': {
    '../../../../core/integrations/github': ['createGitHubRepositoryClient'],
    '../release-model': [
      'orchestratorGitHubRepo',
      'orchestratorReleasePlan',
      'orchestratorReleaseTag',
      'orchestratorWorkflows',
    ],
  },
  'src/app/domain/orchestrator/model.ts': {
    './release-model': [
      'orchestratorGitHubRepo',
      'orchestratorReleasePlan',
      'orchestratorReleaseTag',
      'orchestratorWorkflows',
    ],
  },
  'src/app/setup/worker/privacy-bootstrap.ts': {
    '../../domain/orchestrator/repository/orchestrator': ['protectedOrchestratorStoreApi'],
    '../../../core/platform/storage/vault': [
      'createSecureStorage',
      'createVaultCrypto',
      'createVaultKeyRepository',
    ],
    '../../domain/automation/smart/repository/smart-journal-storage': ['createSmartJournalStorage'],
    '../../domain/orchestrator/api/orchestrator-access': [
      'createOrchestratorAccess',
      'registerOrchestratorMessages',
    ],
    '../../domain/orchestrator/migration/orchestrator-legacy-source': [
      'createOrchestratorLegacySource',
    ],
    '../../domain/orchestrator/migration/orchestrator-migration': ['createOrchestratorMigration'],
    '../../domain/orchestrator/migration/orchestrator-migration-checkpoint': [
      'createOrchestratorMigrationCheckpoint',
    ],
    '../../domain/orchestrator/migration/orchestrator-migration-coordinator': [
      'createOrchestratorMigrationCoordinator',
    ],
    '../../domain/orchestrator/repository/orchestrator-records': ['createOrchestratorRecords'],
    '../../domain/privacy/api/privacy-bridge': ['registerPrivacyConsentMessages'],
    '../../domain/privacy/repository/privacy-consent': ['createPrivacyConsentRepository'],
    '../../domain/privacy/runtime/privacy-admission': [
      'createPrivacyAdmission',
      'registerPrivacyAdmissionMessages',
    ],
    '../../domain/privacy/runtime/privacy-lifecycle': ['createPrivacyLifecycle'],
    '../../domain/sessions/repository/manager-storage': [
      'createManagerStorage',
      'registerManagerStorageMessages',
    ],
    '../../domain/settings/api/settings-access': [
      'createSettingsAccess',
      'registerSettingsMessages',
    ],
    '../../domain/settings/repository/settings-migration': ['createGlobalSettingsRepository'],
    '../../domain/settings/settings': ['DEFAULTS', 'validateSettings'],
  },
  'src/app/domain/settings/api/settings-access.ts': {
    '../settings': ['DEFAULTS', 'validateSettings'],
  },
  'src/app/domain/privacy/runtime/shutdown.ts': {
    '../../sessions/runtime/lease-context': ['leaseMessaging', 'leaseTabs', 'locks', 'serialized'],
    './stop-state': ['privacyStopState'],
  },
  'src/app/domain/automation/smart/journal-rpc.ts': {
    '../../privacy/runtime/stop-state': ['privacyStopState'],
    '../../sessions/model': ['automationSettings', 'chatRoute', 'sessionKey'],
    '../../sessions/runtime/lease-context': ['leaseTabs', 'locks', 'serialized'],
    '../../settings/settings': ['validSmartCheckpoint'],
  },
  'src/app/domain/sessions/runtime/lease-context.ts': {
    '../../../../core/platform/tool/locking': ['ToolLocking'],
    '../../../../core/platform/tool/messaging': ['ToolMessaging'],
    '../../../../core/platform/tool/storage': ['ToolStorage'],
    '../../../../core/platform/tool/tabs': ['ToolTabs'],
  },
  'src/app/domain/sessions/runtime/lease-rpc.ts': {
    '../../privacy/runtime/stop-state': ['privacyStopState'],
    '../model': ['managerConfig'],
    './lease-context': [
      'isAlive',
      'leasePlatform',
      'leaseStorage',
      'leaseTabs',
      'locks',
      'serialized',
    ],
  },
  'src/app/domain/sessions/runtime/manager.ts': {
    '../../../../core/platform/tool/alarms': ['ToolAlarms'],
    '../../../../core/platform/tool/locking': ['ToolLocking'],
    '../../../../core/platform/tool/messaging': ['ToolMessaging'],
    '../../../../core/platform/tool/permissions': ['ToolPermissions'],
    '../../../../core/platform/tool/storage': ['ToolStorage'],
    '../../../../core/platform/tool/tabs': ['ToolTabs'],
    '../../chat/runtime/content-script': ['injectChatContent'],
    '../../chat/runtime/service': ['createChatRuntimeService'],
    '../../profile/service': ['createProfileService'],
    '../api/manager-commands': ['createManagerCommands'],
    '../model': ['managerConfig'],
    '../repository/session-state': ['createSessionStateRepository'],
    '../service': ['createSessionService'],
    './lifecycle': ['createManagerLifecycle'],
    './queue-execution': ['createQueueExecutionService'],
    './queue-scheduler': ['createManagerQueueScheduler'],
  },
  'src/app/domain/sessions/api/manager-commands.ts': {
    '../model': ['activeMode', 'chatRoute', 'managerConfig', 'requireManagerStatusReply'],
  },
  'src/app/domain/sessions/runtime/lifecycle.ts': {
    '../model': ['activeMode', 'chatRoute', 'requireManagerStatusReply', 'sessionKey'],
    '../summary': ['summarizeManagerSession'],
  },
  'src/app/domain/sessions/runtime/queue-scheduler.ts': { '../model': ['queueCandidate'] },
  'src/app/domain/sessions/runtime/queue-execution.ts': {
    '../model': ['activeMode', 'queueCandidate', 'requireManagerStatusReply', 'sessionKey'],
  },
  'src/app/domain/profile/service.ts': {
    '../settings/settings': ['validateSettings'],
    '../sessions/model': ['activeMode', 'automationSettings', 'chatRoute', 'sessionKey'],
  },
  'src/app/domain/chat/runtime/service.ts': { '../../sessions/model': ['chatRoute'] },
  'src/app/domain/chat/runtime/content-script.ts': {
    '../../../../core/platform/tool/scripting': ['ToolScripting'],
  },
  'src/app/domain/sessions/service.ts': {
    './model': ['activeMode', 'chatRoute'],
    './summary': ['summarizeManagerSession'],
  },
  'src/app/domain/automation/runtime/controller.ts': {
    '../../../../core/integrations/chatgpt': [
      'createChatGptAdapter',
      'createChatGptComposer',
      'observeChatGptPage',
    ],
    '../../privacy/api/privacy-client': ['createPrivacyClient'],
    '../../settings/settings': [
      'DEFAULTS',
      'matchesStop',
      'smartMarker',
      'validateSettings',
      'validSmartCheckpoint',
    ],
    '../policy': ['continuationStopReason'],
    '../smart': [
      'createSmartStatusReader',
      'smartTaskContinuationPrompt',
      'smartTaskDecision',
      'smartTaskInitialState',
      'smartTaskStartPrompt',
    ],
    '../turn': ['sameTurn'],
    './controller-commands': ['createControllerCommands'],
    './controller-status': ['createControllerStatus'],
    './effect-admission': ['createEffectAdmission'],
    './generation-lifecycle': ['createGenerationLifecycleService'],
    './log': ['createAutomationLog'],
    './manual-interaction': ['createManualInteractionService'],
    './navigation': ['createNavigationService'],
    './orchestrator-bridge': ['createOrchestratorBridgeService'],
    './reporter': ['createSessionReporter'],
    './run-lifecycle': ['createAutomationRunState', 'createRunLifecycleService'],
    './smart-attempt': ['createSmartAttemptService'],
    './smart-continuation': ['createSmartContinuationService'],
    './smart-journal': ['createSmartJournalService'],
    './submission': ['createSubmissionService'],
    './technical-recovery': ['createTechnicalRecoveryService'],
    './timers': ['createAutomationTimers'],
  },
  'src/app/domain/privacy/api/privacy-client.ts': {
    '../../../../core/platform/tool/messaging': ['ToolMessaging'],
  },
  'src/app/domain/automation/policy.ts': { '../settings/settings': ['matchesStop'] },
  'src/app/domain/automation/smart/protocol.ts': {
    '../../settings/settings': ['SMART_TASK_MARKER_FIELDS', 'smartMarker'],
  },
  'src/app/domain/automation/smart/prompts.ts': {
    '../../settings/settings': ['DEFAULTS', 'renderSmartTemplate'],
  },
  'src/app/domain/automation/smart/state-machine.ts': {
    '../../settings/settings': ['smartMissingPolicy'],
  },
  'src/app/domain/sessions/model.ts': { '../settings/settings': ['DEFAULTS'] },
  'src/app/domain/sessions/summary.ts': {
    '../settings/settings': ['RUN_STATE_LABELS'],
    './model': ['activeMode'],
  },
});
const compiled = new Map();

function compileModule(file, binding) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chatforge-ts-'));
  try {
    const input = path.join(root, file);
    const args = [
      'exec',
      '--yes',
      '--package=typescript@5.8.3',
      '--',
      'tsc',
      '--target',
      'ES2022',
      '--module',
      'commonjs',
      '--strict',
      '--noEmitOnError',
      '--outDir',
      directory,
      '--lib',
      'ES2022,ES2023.Array,DOM,DOM.Iterable',
      '--rootDir',
      root,
      input,
    ];
    // npm supplies its CLI path when invoked through a package script.
    const npm = process.env.npm_execpath;
    execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
      cwd: root,
      stdio: 'inherit',
    });
    let output = fs.readFileSync(path.join(directory, file.replace(/\.ts$/, '.js')), 'utf8');
    for (const [specifier, exports] of Object.entries(classicImports[file] || {})) {
      const request = 'require(' + JSON.stringify(specifier) + ')';
      if (!output.includes(request)) throw Error('Missing declared runtime import: ' + file);
      const getters = exports.map((name) => 'get ' + name + '() { return ' + name + '; }');
      output = output.replaceAll(request, '({ ' + getters.join(', ') + ' })');
    }
    // Never ship a browser-side module loader. Unregistered value imports fail the build.
    if (/\brequire\s*\(/.test(output)) throw Error('Unsupported runtime import: ' + file);
    // Preserve classic function globals (including globalThis access and reinjection).
    // Only the original lexical Tool constants stay const.
    const names = Array.isArray(binding) ? binding : [binding];
    if (names.length === 0) {
      return ['(() => {', 'const exports = {};', output, '})();'].join('\n');
    }
    const declaration =
      names.length === 1 && names[0].startsWith('Tool') && names[0] !== 'ToolMessaging'
        ? 'const '
        : 'var ';
    const target = names.length === 1 ? names[0] : '{ ' + names.join(', ') + ' }';
    const result = names.length === 1 ? 'exports.' + names[0] : 'exports';
    return [
      declaration + target + ' = (() => {',
      'const exports = {};',
      output,
      'return ' + result + ';',
      '})();',
    ].join('\n');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function readRuntimeSource(file) {
  if (Object.hasOwn(moduleBindings, file)) {
    if (!compiled.has(file)) compiled.set(file, compileModule(file, moduleBindings[file]));
    return compiled.get(file);
  }
  if (!file.endsWith('.js')) throw Error('Unregistered runtime source: ' + file);
  return fs.readFileSync(path.join(root, file), 'utf8');
}

module.exports = { readRuntimeSource, moduleBindings };
