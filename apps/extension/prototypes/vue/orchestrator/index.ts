import { createApp, h, render } from 'vue';
import type { TaskHeader, TaskRows } from '../../../src/app/orchestrator/task-view';
import { mountOrchestratorFixture } from './fixture';
import OrchestratorArtifactOptions from './OrchestratorArtifactOptions.vue';
import OrchestratorProjectEditor from './OrchestratorProjectEditor.vue';
import OrchestratorTaskDetail from './OrchestratorTaskDetail.vue';
import OrchestratorTaskList from './OrchestratorTaskList.vue';

createApp(OrchestratorProjectEditor).mount(document.querySelector('#project-editor')!);

mountOrchestratorFixture(
  (root, onSelect) => {
    const instance = createApp(OrchestratorTaskList, { onSelect }).mount(root) as unknown as {
      render: (rows: TaskRows) => void;
    };
    return instance.render;
  },
  (root) => {
    const instance = createApp(OrchestratorTaskDetail).mount(root) as unknown as {
      render: (header: TaskHeader) => void;
    };
    return instance.render;
  },
  (select, options) => render(h(OrchestratorArtifactOptions, { options }), select),
);
