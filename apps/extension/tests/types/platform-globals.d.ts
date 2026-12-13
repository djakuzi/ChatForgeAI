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
