import { createApp } from 'vue';
import DashboardSummary from './DashboardSummary.vue';
import type {
  DashboardControlsData,
  DashboardGroupAction,
  DashboardMetricsData,
} from './dashboard-view.type';

export type DashboardSummaryView = {
  render: (metrics: DashboardMetricsData, controls: DashboardControlsData) => void;
  unmount: () => void;
};

export function mountDashboardSummary(
  toolbarRoot: Element,
  metricsRoot: Element,
  onSelect: (checked: boolean) => void,
  onAction: (action: DashboardGroupAction) => void,
): DashboardSummaryView {
  metricsRoot.replaceChildren();
  const app = createApp(DashboardSummary, { metricsTarget: metricsRoot, onSelect, onAction });
  const instance = app.mount(toolbarRoot) as unknown as {
    render: (metrics: DashboardMetricsData, controls: DashboardControlsData) => void;
  };
  return {
    render(nextMetrics, nextControls) {
      instance.render(nextMetrics, nextControls);
    },
    unmount() {
      app.unmount();
      metricsRoot.replaceChildren();
    },
  };
}
