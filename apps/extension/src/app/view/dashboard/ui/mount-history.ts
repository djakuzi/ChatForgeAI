import { createApp } from 'vue';
import DashboardHistory from './DashboardHistory.vue';
import type { HistoryMount, HistoryProjection, SavedChatProjection } from './dashboard-view.type';

export const mountDashboardHistory: HistoryMount = (targets, onOpen, onForget) => {
  targets.historyMetrics.replaceChildren();
  targets.historySummary.replaceChildren();
  targets.savedChats.replaceChildren();
  const app = createApp(DashboardHistory, {
    metricsTarget: targets.historyMetrics,
    summaryTarget: targets.historySummary,
    savedChatsTarget: targets.savedChats,
    onOpen,
    onForget,
  });
  const instance = app.mount(targets.historyList) as unknown as {
    render: (projection: HistoryProjection, savedChats: SavedChatProjection[]) => void;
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
