import { mountOrchestrator } from '../../../src/app/orchestrator/orchestrator-controller';
import { mountVueOrchestratorUi } from './mount-ui';

mountOrchestrator(mountVueOrchestratorUi());
