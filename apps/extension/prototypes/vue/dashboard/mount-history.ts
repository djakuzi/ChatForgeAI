import { createApp } from 'vue';
import DashboardHistory from './DashboardHistory.vue';
import type { HistoryMount } from './history-fixture';

export const mountVueHistory: HistoryMount = (targets, onOpen, onForget) => {
  const app = createApp(DashboardHistory, {
    metricsTarget: targets.historyMetrics,
    summaryTarget: targets.historySummary,
    savedChatsTarget: targets.savedChats,
    onOpen,
    onForget,
  });
  const instance = app.mount(targets.historyList) as unknown as {
    render: Parameters<HistoryMount>[0] extends never
      ? never
      : (projection: import('./history-fixture').HistoryProjection,
        savedChats: import('./history-fixture').SavedChatProjection[]) => void;
  };
  return {
    render: instance.render,
    unmount() {
      app.unmount();
      targets.historyMetrics.replaceChildren();
      targets.historySummary.replaceChildren();
      targets.savedChats.replaceChildren();
    },
  };
};
