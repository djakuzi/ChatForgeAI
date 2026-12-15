import { mountOrchestratorFixture } from './fixture';
import {
  mountNativeTaskHeader,
  mountNativeTaskRows,
  renderNativeArtifactOptions,
} from './vanilla-view';

mountOrchestratorFixture(mountNativeTaskRows, mountNativeTaskHeader, renderNativeArtifactOptions);
