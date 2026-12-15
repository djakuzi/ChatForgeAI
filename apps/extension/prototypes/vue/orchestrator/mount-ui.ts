import { createApp, h, render } from 'vue';
import type { App } from 'vue';
import type { OrchestratorUi } from '../../../src/app/orchestrator/orchestrator-controller';
import type { TaskHeader, TaskRows } from '../../../src/app/orchestrator/task-view';
import OrchestratorArtifactOptions from './OrchestratorArtifactOptions.vue';
import OrchestratorProjectEditor from './OrchestratorProjectEditor.vue';
import OrchestratorTaskDetail from './OrchestratorTaskDetail.vue';
import OrchestratorTaskList from './OrchestratorTaskList.vue';

export function mountVueOrchestratorUi(): OrchestratorUi {
  const apps: App[] = [];
  let artifactSelect: HTMLSelectElement | undefined;
  const editor = createApp(OrchestratorProjectEditor);
  editor.mount(document.querySelector('#project-editor')!);
  apps.push(editor);

  return {
    mountRows(root, onSelect) {
      const app = createApp(OrchestratorTaskList, { onSelect });
      const instance = app.mount(root) as unknown as { render: (rows: TaskRows) => void };
      apps.push(app);
      return instance.render;
    },
    mountHeader(root) {
      const app = createApp(OrchestratorTaskDetail);
      const instance = app.mount(root) as unknown as { render: (header: TaskHeader) => void };
      apps.push(app);
      return instance.render;
    },
    renderArtifactOptions(select, options) {
      artifactSelect = select;
      render(h(OrchestratorArtifactOptions, { options }), select);
    },
    unmount() {
      if (artifactSelect) render(null, artifactSelect);
      artifactSelect = undefined;
      for (const app of apps.splice(0).reverse()) app.unmount();
    },
  };
}
