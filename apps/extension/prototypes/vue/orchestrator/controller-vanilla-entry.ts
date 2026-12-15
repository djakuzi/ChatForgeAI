import { mountOrchestrator } from '../../../src/app/view/orchestrator/orchestrator-controller';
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
