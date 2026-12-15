import { mountOrchestrator } from '../../../src/app/orchestrator/orchestrator-controller';
import { mountNativeTaskHeader, mountNativeTaskRows } from '../../../src/app/orchestrator/task-view';

mountOrchestrator({
  mountRows: mountNativeTaskRows,
  mountHeader: mountNativeTaskHeader,
});
