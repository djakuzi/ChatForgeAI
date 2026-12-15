import type {
  dashboardControls,
  dashboardHistory,
  dashboardMetrics,
  dashboardSavedChats,
} from '../dashboard-presenter';
import type { CardAction, CardRow } from './card.type';

export type DashboardGroupAction = 'START' | 'PAUSE' | 'RESUME' | 'STOP' | 'STOP_ALL';
export type DashboardMetricsData = ReturnType<typeof dashboardMetrics>;
export type DashboardControlsData = ReturnType<typeof dashboardControls>;

export type HistoryProjection = ReturnType<typeof dashboardHistory>;
export type SavedChatProjection = ReturnType<typeof dashboardSavedChats>[number];

export type HistoryTargets = {
  historyList: Element;
  historyMetrics: Element;
  historySummary: Element;
  savedChats: Element;
};

export type HistoryView = {
  render: (projection: HistoryProjection, savedChats: SavedChatProjection[]) => void;
  unmount: () => void;
};

export type HistoryMount = (
  targets: HistoryTargets,
  onOpen: (url: string) => void,
  onForget: (key: string) => void,
) => HistoryView;

export type DashboardViewTargets = {
  cards: Element;
  metrics: Element;
  toolbar: Element;
  history: HistoryTargets;
};

export type DashboardViewHandlers = {
  onCardAction: (id: number, action: CardAction) => void;
  onCardSelect: (id: number, checked: boolean) => void;
  onSelectAll: (checked: boolean) => void;
  onGroupAction: (action: DashboardGroupAction) => void;
  onSavedChatOpen: (url: string) => void;
  onSavedChatForget: (key: string) => void;
};

export type DashboardView = {
  renderCards: (rows: CardRow[]) => void;
  renderSummary: (metrics: DashboardMetricsData, controls: DashboardControlsData) => void;
  renderHistory: HistoryView['render'];
  unmount: () => void;
};

export type DashboardViewMount = (
  targets: DashboardViewTargets,
  handlers: DashboardViewHandlers,
) => DashboardView;
