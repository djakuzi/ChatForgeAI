import type { dashboardControls, dashboardMetrics } from '../dashboard-presenter';
import type { CardAction, CardRow } from './card.type';

export type DashboardGroupAction = 'START' | 'PAUSE' | 'RESUME' | 'STOP' | 'STOP_ALL';
export type DashboardMetricsData = ReturnType<typeof dashboardMetrics>;
export type DashboardControlsData = ReturnType<typeof dashboardControls>;

export type DashboardViewTargets = {
  cards: Element;
  metrics: Element;
  toolbar: Element;
};

export type DashboardViewHandlers = {
  onCardAction: (id: number, action: CardAction) => void;
  onCardSelect: (id: number, checked: boolean) => void;
  onSelectAll: (checked: boolean) => void;
  onGroupAction: (action: DashboardGroupAction) => void;
};

export type DashboardView = {
  renderCards: (rows: CardRow[]) => void;
  renderSummary: (metrics: DashboardMetricsData, controls: DashboardControlsData) => void;
  unmount: () => void;
};

export type DashboardViewMount = (
  targets: DashboardViewTargets,
  handlers: DashboardViewHandlers,
) => DashboardView;
