import type { CardMode, dashboardCard } from '../dashboard-presenter';

export type CardRow = ReturnType<typeof dashboardCard> & {
  id: number;
  name: string;
  mode: CardMode;
  selected: boolean;
};

export type CardAction = 'START' | 'PAUSE' | 'RESUME' | 'STOP' | 'EDIT' | 'LOG' | 'OPEN';

export type DashboardCardView = {
  render: (rows: CardRow[]) => void;
};

export type DashboardCardMount = (
  root: Element,
  onAction: (id: number, action: CardAction) => void,
  onSelect: (id: number, checked: boolean) => void,
) => DashboardCardView & { unmount: () => void };
