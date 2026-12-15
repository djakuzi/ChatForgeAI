import { mountOrchestrator } from '../../../src/app/orchestrator/orchestrator-controller';
import {
  mountNativeTaskHeader,
  mountNativeTaskRows,
  renderNativeArtifactOptions,
} from './vanilla-view';

mountOrchestrator({
  mountRows: mountNativeTaskRows,
  mountHeader: mountNativeTaskHeader,
  renderArtifactOptions: renderNativeArtifactOptions,
});
