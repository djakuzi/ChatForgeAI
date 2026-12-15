// Test-only composition root. Never include this entry in an extension package.
import '../../src/app/view/orchestrator/orchestrator';
import { orchestratorVerifyGitHub } from '../../src/app/domain/orchestrator/api/github-verification';
import { orchestratorDefaultWorkflow } from '../../src/app/domain/orchestrator/model';
import { orchestratorSummary } from '../../src/app/domain/orchestrator/repository/business-api';
import { openOrchestratorStore } from '../../src/app/domain/orchestrator/repository/orchestrator';
import { uiNoticeHistory } from '../../src/app/shared/theme';

// Importing the UI and diagnostics in the same graph preserves shared module identity.
Object.assign(globalThis, {
  openOrchestratorStore,
  orchestratorDefaultWorkflow,
  orchestratorSummary,
  orchestratorVerifyGitHub,
  uiNoticeHistory,
});
