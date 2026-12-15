import { createApp } from 'vue';
import type { TaskRows } from '../../../src/app/orchestrator/task-view';
import { mountOrchestratorFixture } from './fixture';
import OrchestratorTaskList from './OrchestratorTaskList.vue';

mountOrchestratorFixture((root, onSelect) => {
  const instance = createApp(OrchestratorTaskList, { onSelect }).mount(root) as unknown as {
    render: (rows: TaskRows) => void;
  };
  return instance.render;
});
