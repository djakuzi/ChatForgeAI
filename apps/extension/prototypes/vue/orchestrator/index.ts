import { mountOrchestratorFixture } from './fixture';
import { mountVueOrchestratorUi } from '../../../src/app/view/orchestrator/ui/mount-ui';

const ui = mountVueOrchestratorUi();
mountOrchestratorFixture(ui.mountRows, ui.mountHeader, ui.renderArtifactOptions);
