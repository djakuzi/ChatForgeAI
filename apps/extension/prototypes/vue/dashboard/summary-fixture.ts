import { DEFAULTS } from '../../../src/app/domain/settings/settings';
import type { DashboardState } from '../../../src/app/dashboard/dashboard-presenter';
import type { ManagerSession } from '../../../src/app/domain/sessions/type';
import type {
  DashboardControlsData,
  DashboardGroupAction,
  DashboardMetricsData,
} from '../../../src/app/dashboard/ui/dashboard-view.type';

export type SummaryMount = (
  targets: { metrics: Element; toolbar: Element },
  onSelect: (checked: boolean) => void,
  onAction: (action: DashboardGroupAction) => void,
) => (metrics: DashboardMetricsData, controls: DashboardControlsData) => void;

export type SummaryScenario =
  | 'none'
  | 'partial'
  | 'all'
  | 'busy'
  | 'denied'
  | 'held'
  | 'empty';

function fixture(empty: boolean): DashboardState {
  const tabs = ['ready', 'running', 'paused', 'queued', 'starting', 'held'].map((title, index) => ({
    id: index + 1,
    route: '/c/' + title,
    title,
  }));
  const sessions = Object.fromEntries(
    tabs.slice(1).map((tab) => [
      tab.id,
      {
        route: tab.route,
        mode: tab.title === 'held' ? 'paused' : tab.title === 'queued' ? 'stopped' : tab.title,
        smartHold: tab.title === 'held',
        canResume: false,
      } as ManagerSession,
    ]),
  );
  return {
    tabs: empty ? [] : tabs,
    sessions: empty ? {} : sessions,
    queue: empty ? [] : [{ id: 4, route: tabs[3].route, settings: { ...DEFAULTS } }],
    profiles: {},
    tempProfiles: {},
    presets: {},
    history: [],
    settings: {},
    revision: 0,
    config: { limit: 5, stagger: 2000 },
  };
}

export function createSummaryScenario(value: SummaryScenario) {
  const data = fixture(value === 'empty');
  const selected = new Set<number>();
  if (value === 'all' || value === 'busy' || value === 'denied')
    data.tabs.forEach((tab) => selected.add(tab.id));
  if (value === 'partial') selected.add(1);
  if (value === 'held') selected.add(6);
  return {
    data,
    selected,
    busy: value === 'busy',
    permission: value !== 'denied',
  };
}
