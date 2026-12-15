import { mountOrchestratorFixture } from './fixture';
import { mountVueOrchestratorUi } from './mount-ui';

const ui = mountVueOrchestratorUi();
mountOrchestratorFixture(ui.mountRows, ui.mountHeader, ui.renderArtifactOptions);
