// Narrow structural ports for the legacy worker storage default and content
// composition. These are not declarations of the complete Chrome API.
declare const chrome: {
  runtime: import('../../src/app/domain/automation/runtime/controller.type').ControllerRuntime &
    import('../../src/app/setup/worker/type').WorkerPlatform['runtime'];
  storage: {
    session: import('../../src/core/platform/tool/storage/type').SessionStorageArea;
  } & import('../../src/app/domain/automation/runtime/controller.type').ContentStorageEvents;
};

// Classic worker compatibility binding emitted from the real TypeScript module.
declare const ToolLocking: typeof import('../../src/core/platform/tool/locking/index').ToolLocking;
declare const ToolStorage: typeof import('../../src/core/platform/tool/storage/index').ToolStorage;
declare const ToolMessaging: typeof import('../../src/core/platform/tool/messaging/index').ToolMessaging;
declare const ToolTabs: typeof import('../../src/core/platform/tool/tabs/index').ToolTabs;
declare const ToolScripting: typeof import('../../src/core/platform/tool/scripting/index').ToolScripting;
declare const ToolPermissions: typeof import('../../src/core/platform/tool/permissions/index').ToolPermissions;
declare const ToolAlarms: typeof import('../../src/core/platform/tool/alarms/index').ToolAlarms;
declare const ToolClipboard: typeof import('../../src/core/platform/tool/clipboard/index').ToolClipboard;

// Trusted worker compatibility bindings; the module API is available from vault/index.ts.
declare const createVaultCrypto: typeof import('../../src/core/platform/storage/vault/vault-crypto').createVaultCrypto;
declare const createVaultKeyRepository: typeof import('../../src/core/platform/storage/vault/vault-keys').createVaultKeyRepository;
declare const createSecureStorage: typeof import('../../src/core/platform/storage/vault/secure-storage').createSecureStorage;

declare const createGitHubRepositoryClient: typeof import('../../src/core/integrations/github/client').createGitHubRepositoryClient;

// Classic content compatibility bindings for reinjection.
declare const createChatGptAdapter: typeof import('../../src/core/integrations/chatgpt/adapter').createChatGptAdapter;
declare const createChatGptComposer: typeof import('../../src/core/integrations/chatgpt/composer').createChatGptComposer;
declare const observeChatGptPage: typeof import('../../src/core/integrations/chatgpt/observer').observeChatGptPage;

// Transitional App model bindings for classic consumers.
declare const orchestratorGitHubRepo: typeof import('../../src/app/domain/orchestrator/release-model').orchestratorGitHubRepo;
declare const orchestratorWorkflows: typeof import('../../src/app/domain/orchestrator/release-model').orchestratorWorkflows;
declare const orchestratorReleaseTag: typeof import('../../src/app/domain/orchestrator/release-model').orchestratorReleaseTag;
declare const orchestratorIsReleaseBump: typeof import('../../src/app/domain/orchestrator/release-model').orchestratorIsReleaseBump;
declare const orchestratorReleasePlan: typeof import('../../src/app/domain/orchestrator/release-model').orchestratorReleasePlan;
declare const sameTurn: typeof import('../../src/app/domain/automation/turn').sameTurn;

// Transitional Settings and policy bindings for classic consumers.
declare const SMART_TASK_MARKER_FIELDS: typeof import('../../src/app/domain/settings/settings').SMART_TASK_MARKER_FIELDS;
declare const smartMarker: typeof import('../../src/app/domain/settings/settings').smartMarker;
declare const SMART_TASK_TEMPLATE_FIELDS: typeof import('../../src/app/domain/settings/settings').SMART_TASK_TEMPLATE_FIELDS;
declare const SMART_TASK_VARIABLES: typeof import('../../src/app/domain/settings/settings').SMART_TASK_VARIABLES;
declare const DEFAULTS: typeof import('../../src/app/domain/settings/settings').DEFAULTS;
declare const smartMissingPolicy: typeof import('../../src/app/domain/settings/settings').smartMissingPolicy;
declare const renderSmartTemplate: typeof import('../../src/app/domain/settings/settings').renderSmartTemplate;
declare const validateSmartTemplates: typeof import('../../src/app/domain/settings/settings').validateSmartTemplates;
declare const invalidSmartMarker: typeof import('../../src/app/domain/settings/settings').invalidSmartMarker;
declare const validateSettings: typeof import('../../src/app/domain/settings/settings').validateSettings;
declare const matchesStop: typeof import('../../src/app/domain/settings/settings').matchesStop;
declare const RUN_STATE_LABELS: typeof import('../../src/app/domain/settings/settings').RUN_STATE_LABELS;
declare const runStateLabel: typeof import('../../src/app/domain/settings/settings').runStateLabel;
declare const runDuration: typeof import('../../src/app/domain/settings/settings').runDuration;
declare const validSmartCheckpoint: typeof import('../../src/app/domain/settings/settings').validSmartCheckpoint;
declare const continuationStopReason: typeof import('../../src/app/domain/automation/policy').continuationStopReason;

// Transitional Session model bindings for classic consumers.
declare const chatRoute: typeof import('../../src/app/domain/sessions/model').chatRoute;
declare const sessionKey: typeof import('../../src/app/domain/sessions/model').sessionKey;
declare const activeMode: typeof import('../../src/app/domain/sessions/model').activeMode;
declare const managerConfig: typeof import('../../src/app/domain/sessions/model').managerConfig;
declare const automationSettings: typeof import('../../src/app/domain/sessions/model').automationSettings;
declare const queueCandidate: typeof import('../../src/app/domain/sessions/model').queueCandidate;
declare const runOutcome: typeof import('../../src/app/domain/sessions/model').runOutcome;
declare const historyStats: typeof import('../../src/app/domain/sessions/model').historyStats;
declare const requireManagerStatusReply: typeof import('../../src/app/domain/sessions/model').requireManagerStatusReply;
declare const summarizeManagerSession: typeof import('../../src/app/domain/sessions/summary').summarizeManagerSession;

// Transitional Smart Task bindings for classic consumers.
declare const SMART_TASK_MARKERS: typeof import('../../src/app/domain/automation/smart/protocol').SMART_TASK_MARKERS;
declare const parseSmartTaskStatus: typeof import('../../src/app/domain/automation/smart/protocol').parseSmartTaskStatus;
declare const smartTaskHasMarker: typeof import('../../src/app/domain/automation/smart/protocol').smartTaskHasMarker;
declare const createSmartStatusReader: typeof import('../../src/app/domain/automation/smart/protocol').createSmartStatusReader;
declare const smartTaskStartPrompt: typeof import('../../src/app/domain/automation/smart/prompts').smartTaskStartPrompt;
declare const smartTaskContinuationPrompt: typeof import('../../src/app/domain/automation/smart/prompts').smartTaskContinuationPrompt;
declare const SMART_TASK_LIMITS: typeof import('../../src/app/domain/automation/smart/state-machine').SMART_TASK_LIMITS;
declare const smartTaskInitialState: typeof import('../../src/app/domain/automation/smart/state-machine').smartTaskInitialState;
declare const smartTaskDecision: typeof import('../../src/app/domain/automation/smart/state-machine').smartTaskDecision;

// Transitional automation runtime bindings for classic consumers.
declare const createAutomationTimers: typeof import('../../src/app/domain/automation/runtime/timers').createAutomationTimers;
declare const createAutomationLog: typeof import('../../src/app/domain/automation/runtime/log').createAutomationLog;
declare const createSessionReporter: typeof import('../../src/app/domain/automation/runtime/reporter').createSessionReporter;
declare const createEffectAdmission: typeof import('../../src/app/domain/automation/runtime/effect-admission').createEffectAdmission;

// Transitional automation service bindings for classic consumers.
declare const createSubmissionService: typeof import('../../src/app/domain/automation/runtime/submission').createSubmissionService;
declare const createNavigationService: typeof import('../../src/app/domain/automation/runtime/navigation').createNavigationService;
declare const createTechnicalRecoveryService: typeof import('../../src/app/domain/automation/runtime/technical-recovery').createTechnicalRecoveryService;
declare const createGenerationLifecycleService: typeof import('../../src/app/domain/automation/runtime/generation-lifecycle').createGenerationLifecycleService;

// Transitional lifecycle and interaction bindings for classic consumers.
declare const createAutomationRunState: typeof import('../../src/app/domain/automation/runtime/run-lifecycle').createAutomationRunState;
declare const createRunLifecycleService: typeof import('../../src/app/domain/automation/runtime/run-lifecycle').createRunLifecycleService;
declare const createManualInteractionService: typeof import('../../src/app/domain/automation/runtime/manual-interaction').createManualInteractionService;
declare const createSmartContinuationService: typeof import('../../src/app/domain/automation/runtime/smart-continuation').createSmartContinuationService;

// Transitional controller bindings for classic consumers.
declare const createControllerStatus: typeof import('../../src/app/domain/automation/runtime/controller-status').createControllerStatus;
declare const createControllerCommands: typeof import('../../src/app/domain/automation/runtime/controller-commands').createControllerCommands;

// Transitional privacy and journal bindings for classic consumers.
declare const createPrivacyClient: typeof import('../../src/app/domain/privacy/api/privacy-client').createPrivacyClient;
declare const createSmartJournalService: typeof import('../../src/app/domain/automation/runtime/smart-journal').createSmartJournalService;
declare const createSmartAttemptService: typeof import('../../src/app/domain/automation/runtime/smart-attempt').createSmartAttemptService;

declare const createOrchestratorBridgeService: typeof import('../../src/app/domain/automation/runtime/orchestrator-bridge').createOrchestratorBridgeService;

// Transitional session and profile bindings for classic consumers.
declare const createProfileService: typeof import('../../src/app/domain/profile/service').createProfileService;
declare const createChatRuntimeService: typeof import('../../src/app/domain/chat/runtime/service').createChatRuntimeService;
declare const injectChatContent: typeof import('../../src/app/domain/chat/runtime/content-script').injectChatContent;
declare const createSessionStateRepository: typeof import('../../src/app/domain/sessions/repository/session-state').createSessionStateRepository;
declare const createSessionService: typeof import('../../src/app/domain/sessions/service').createSessionService;

// Transitional queue bindings for classic consumers.
declare const createManagerQueueScheduler: typeof import('../../src/app/domain/sessions/runtime/queue-scheduler').createManagerQueueScheduler;
declare const createQueueExecutionService: typeof import('../../src/app/domain/sessions/runtime/queue-execution').createQueueExecutionService;
declare const createManagerLifecycle: typeof import('../../src/app/domain/sessions/runtime/lifecycle').createManagerLifecycle;
declare const createManagerStorage: typeof import('../../src/app/domain/sessions/repository/manager-storage').createManagerStorage;
declare const registerManagerStorageMessages: typeof import('../../src/app/domain/sessions/repository/manager-storage').registerManagerStorageMessages;
declare const createManagerCommands: typeof import('../../src/app/domain/sessions/api/manager-commands').createManagerCommands;
declare const leasePlatform: typeof import('../../src/app/domain/sessions/runtime/lease-context').leasePlatform;
declare const serialized: typeof import('../../src/app/domain/sessions/runtime/lease-context').serialized;
declare const leaseStorage: typeof import('../../src/app/domain/sessions/runtime/lease-context').leaseStorage;
declare const leaseMessaging: typeof import('../../src/app/domain/sessions/runtime/lease-context').leaseMessaging;
declare const leaseTabs: typeof import('../../src/app/domain/sessions/runtime/lease-context').leaseTabs;
declare const locks: typeof import('../../src/app/domain/sessions/runtime/lease-context').locks;
declare const isAlive: typeof import('../../src/app/domain/sessions/runtime/lease-context').isAlive;
declare const isSmartJournalRequest: typeof import('../../src/app/domain/automation/smart/journal-rpc').isSmartJournalRequest;
declare const smartAttempt: typeof import('../../src/app/domain/automation/smart/journal-rpc').smartAttempt;
declare const createPrivacyConsentRepository: typeof import('../../src/app/domain/privacy/repository/privacy-consent').createPrivacyConsentRepository;
declare const createPrivacyLifecycle: typeof import('../../src/app/domain/privacy/runtime/privacy-lifecycle').createPrivacyLifecycle;
declare const createPrivacyAdmission: typeof import('../../src/app/domain/privacy/runtime/privacy-admission').createPrivacyAdmission;
declare const registerPrivacyAdmissionMessages: typeof import('../../src/app/domain/privacy/runtime/privacy-admission').registerPrivacyAdmissionMessages;
declare const registerPrivacyConsentMessages: typeof import('../../src/app/domain/privacy/api/privacy-bridge').registerPrivacyConsentMessages;
declare const createSettingsAccess: typeof import('../../src/app/domain/settings/api/settings-access').createSettingsAccess;
declare const registerSettingsMessages: typeof import('../../src/app/domain/settings/api/settings-access').registerSettingsMessages;
declare const createGlobalSettingsRepository: typeof import('../../src/app/domain/settings/repository/settings-migration').createGlobalSettingsRepository;
declare const createSmartJournalStorage: typeof import('../../src/app/domain/automation/smart/repository/smart-journal-storage').createSmartJournalStorage;
declare const createOrchestratorRecords: typeof import('../../src/app/domain/orchestrator/repository/orchestrator-records').createOrchestratorRecords;
declare const createOrchestratorLegacySource: typeof import('../../src/app/domain/orchestrator/migration/orchestrator-legacy-source').createOrchestratorLegacySource;
declare const createOrchestratorMigration: typeof import('../../src/app/domain/orchestrator/migration/orchestrator-migration').createOrchestratorMigration;
declare const createOrchestratorMigrationCheckpoint: typeof import('../../src/app/domain/orchestrator/migration/orchestrator-migration-checkpoint').createOrchestratorMigrationCheckpoint;
declare const createOrchestratorMigrationCoordinator: typeof import('../../src/app/domain/orchestrator/migration/orchestrator-migration-coordinator').createOrchestratorMigrationCoordinator;
declare const createOrchestratorAccess: typeof import('../../src/app/domain/orchestrator/api/orchestrator-access').createOrchestratorAccess;
declare const registerOrchestratorMessages: typeof import('../../src/app/domain/orchestrator/api/orchestrator-access').registerOrchestratorMessages;
declare const ORCHESTRATOR_LIMITS: typeof import('../../src/app/domain/orchestrator/model').ORCHESTRATOR_LIMITS;
declare const orchestratorText: typeof import('../../src/app/domain/orchestrator/model').orchestratorText;
declare const orchestratorDefaultWorkflow: typeof import('../../src/app/domain/orchestrator/model').orchestratorDefaultWorkflow;
declare const orchestratorProjectRoute: typeof import('../../src/app/domain/orchestrator/model').orchestratorProjectRoute;
declare const orchestratorProjectKey: typeof import('../../src/app/domain/orchestrator/model').orchestratorProjectKey;
declare const orchestratorChat: typeof import('../../src/app/domain/orchestrator/model').orchestratorChat;
declare const orchestratorFindTab: typeof import('../../src/app/domain/orchestrator/model').orchestratorFindTab;
declare const orchestratorRotationCandidates: typeof import('../../src/app/domain/orchestrator/model').orchestratorRotationCandidates;
declare const orchestratorValidateFlow: typeof import('../../src/app/domain/orchestrator/model').orchestratorValidateFlow;
declare const orchestratorIsAgentKind: typeof import('../../src/app/domain/orchestrator/model').orchestratorIsAgentKind;
declare const orchestratorIsAgentStatus: typeof import('../../src/app/domain/orchestrator/model').orchestratorIsAgentStatus;
declare const orchestratorModelRecord: typeof import('../../src/app/domain/orchestrator/model').orchestratorModelRecord;
declare const orchestratorProject: typeof import('../../src/app/domain/orchestrator/model').orchestratorProject;
declare const orchestratorTask: typeof import('../../src/app/domain/orchestrator/model').orchestratorTask;
declare const orchestratorNext: typeof import('../../src/app/domain/orchestrator/model').orchestratorNext;
declare const orchestratorStart: typeof import('../../src/app/domain/orchestrator/model').orchestratorStart;
declare const orchestratorNode: typeof import('../../src/app/domain/orchestrator/model').orchestratorNode;
declare const orchestratorNeedsPreflight: typeof import('../../src/app/domain/orchestrator/model').orchestratorNeedsPreflight;
declare const orchestratorFail: typeof import('../../src/app/domain/orchestrator/model').orchestratorFail;
declare const orchestratorApply: typeof import('../../src/app/domain/orchestrator/model').orchestratorApply;
declare const orchestratorAccept: typeof import('../../src/app/domain/orchestrator/model').orchestratorAccept;
declare const orchestratorRecover: typeof import('../../src/app/domain/orchestrator/model').orchestratorRecover;
declare const orchestratorReplaceSession: typeof import('../../src/app/domain/orchestrator/model').orchestratorReplaceSession;
declare const orchestratorContextArtifacts: typeof import('../../src/app/domain/orchestrator/model').orchestratorContextArtifacts;
declare const orchestratorPrompt: typeof import('../../src/app/domain/orchestrator/model').orchestratorPrompt;
declare const orchestratorReport: typeof import('../../src/app/domain/orchestrator/model').orchestratorReport;
declare const orchestratorVerifyBaseline: typeof import('../../src/app/domain/orchestrator/api/github-verification').orchestratorVerifyBaseline;
declare const orchestratorVerifyPreflight: typeof import('../../src/app/domain/orchestrator/api/github-verification').orchestratorVerifyPreflight;
declare const orchestratorVerifyGitHub: typeof import('../../src/app/domain/orchestrator/api/github-verification').orchestratorVerifyGitHub;
declare const orchestratorTerminal: typeof import('../../src/app/domain/orchestrator/repository/business-api').orchestratorTerminal;
declare const orchestratorSummary: typeof import('../../src/app/domain/orchestrator/repository/business-api').orchestratorSummary;
declare const orchestratorBusinessApi: typeof import('../../src/app/domain/orchestrator/repository/business-api').orchestratorBusinessApi;
declare const openOrchestratorStore: typeof import('../../src/app/domain/orchestrator/repository/orchestrator').openOrchestratorStore;
declare const orchestratorStoreApi: typeof import('../../src/app/domain/orchestrator/repository/orchestrator').orchestratorStoreApi;
declare const protectedOrchestratorStoreApi: typeof import('../../src/app/domain/orchestrator/repository/orchestrator').protectedOrchestratorStoreApi;
declare const applyTheme: typeof import('../../src/app/shared/theme').applyTheme;
declare const uiNoticeHistory: typeof import('../../src/app/shared/theme').uiNoticeHistory;
declare const clearUiNoticeHistory: typeof import('../../src/app/shared/theme').clearUiNoticeHistory;
declare const resetUiFieldErrors: typeof import('../../src/app/shared/theme').resetUiFieldErrors;
declare const showUiNotice: typeof import('../../src/app/shared/theme').showUiNotice;
declare const createPrivacyPage: typeof import('../../src/app/shared/page-gate').createPrivacyPage;
declare const requestGlobalSettings: typeof import('../../src/app/shared/page-gate').requestGlobalSettings;
declare const requestManagerData: typeof import('../../src/app/shared/page-gate').requestManagerData;
declare const orchestratorMigrationFailure: typeof import('../../src/app/view/orchestrator/migration-runner').orchestratorMigrationFailure;
declare const createOrchestratorMigrationRunner: typeof import('../../src/app/view/orchestrator/migration-runner').createOrchestratorMigrationRunner;
declare const createPopupView: typeof import('../../src/app/view/popup/view').createPopupView;
declare const showFieldError: typeof import('../../src/app/shared/theme').showFieldError;
declare const uiFieldError: typeof import('../../src/app/shared/theme').uiFieldError;
