import {
  mountNativeTaskHeader,
  mountNativeTaskRows,
} from '../../../src/app/orchestrator/task-view';
import { mountOrchestratorFixture } from './fixture';

mountOrchestratorFixture(mountNativeTaskRows, mountNativeTaskHeader);
