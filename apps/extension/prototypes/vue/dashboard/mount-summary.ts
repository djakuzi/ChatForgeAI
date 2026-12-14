import { createApp, h, shallowRef } from 'vue';
import DashboardMetrics from './DashboardMetrics.vue';
import DashboardToolbar from './DashboardToolbar.vue';
import type { Controls, Metrics, SummaryMount } from './summary-fixture';

export const mountVueSummary: SummaryMount = (onSelect, onAction) => {
  const metrics = shallowRef<Metrics>();
  const controls = shallowRef<Controls>();
  createApp({
    render: () => (metrics.value ? h(DashboardMetrics, { metrics: metrics.value }) : null),
  }).mount(document.querySelector('.manager-metrics[aria-label="Сводка"]')!);
  createApp({
    render: () =>
      controls.value
        ? h(DashboardToolbar, { controls: controls.value, onSelect, onAction })
        : null,
  }).mount(document.querySelector('.manager-toolbar')!);
  return (nextMetrics, nextControls) => {
    metrics.value = nextMetrics;
    controls.value = nextControls;
  };
};
