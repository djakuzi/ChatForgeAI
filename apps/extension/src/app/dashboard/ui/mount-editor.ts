import { createApp } from 'vue';
import DashboardEditor from './DashboardEditor.vue';

export function mountDashboardEditor(root: Element) {
  createApp(DashboardEditor).mount(root);
}
