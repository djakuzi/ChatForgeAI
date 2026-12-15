import { createApp, Fragment, h, shallowRef, Teleport } from 'vue';
import DashboardMetrics from './DashboardMetrics.vue';
import DashboardToolbar from './DashboardToolbar.vue';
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
  const metrics = shallowRef<DashboardMetricsData>();
  const controls = shallowRef<DashboardControlsData>();
  metricsRoot.replaceChildren();
  const app = createApp({
    render: () =>
      h(Fragment, null, [
        controls.value
          ? h(DashboardToolbar, { controls: controls.value, onSelect, onAction })
          : null,
        h(
          Teleport,
          { to: metricsRoot },
          metrics.value ? h(DashboardMetrics, { metrics: metrics.value }) : null,
        ),
      ]),
  });
  app.mount(toolbarRoot);
  return {
    render(nextMetrics, nextControls) {
      metrics.value = nextMetrics;
      controls.value = nextControls;
    },
    unmount() {
      app.unmount();
      metricsRoot.replaceChildren();
    },
  };
}
