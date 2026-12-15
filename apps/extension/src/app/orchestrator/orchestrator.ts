import { mountOrchestrator } from './orchestrator-controller';
import { mountNativeTaskHeader, mountNativeTaskRows } from './task-view';

mountOrchestrator({
  mountRows: mountNativeTaskRows,
  mountHeader: mountNativeTaskHeader,
});
