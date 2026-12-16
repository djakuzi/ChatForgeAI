import { createApp } from 'vue';
import DashboardLog from './DashboardLog.vue';
import DashboardQueue from './DashboardQueue.vue';

export function mountDashboardAuxiliary(queue: Element, log: Element) {
  createApp(DashboardQueue).mount(queue);
  const instance = createApp(DashboardLog).mount(log) as unknown as {
    render: (entries: string[]) => void;
  };
  return instance.render;
}
