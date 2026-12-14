import {
  dashboardControls,
  dashboardMetrics,
} from '../../../src/app/dashboard/dashboard-presenter';
import { DEFAULTS } from '../../../src/app/domain/settings/settings';
import type { DashboardState } from '../../../src/app/dashboard/dashboard-presenter';
import type { ManagerSession } from '../../../src/app/domain/sessions/type';

export type Metrics = ReturnType<typeof dashboardMetrics>;
export type Controls = ReturnType<typeof dashboardControls>;
export type GroupAction = 'START' | 'PAUSE' | 'RESUME' | 'STOP' | 'STOP_ALL';
export type SummaryMount = (
  onSelect: (checked: boolean) => void,
  onAction: (action: GroupAction) => void,
) => (metrics: Metrics, controls: Controls) => void;

type Scenario = 'none' | 'partial' | 'all' | 'busy' | 'denied' | 'held' | 'empty';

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

export function mountSummaryFixture(mount: SummaryMount) {
  let scenario: Scenario = 'none';
  let data = fixture(false);
  const selected = new Set<number>();
  const events: string[] = [];
  const render = mount(
    (checked) => {
      events.push('select:' + checked);
      selected.clear();
      if (checked) data.tabs.forEach((tab) => selected.add(tab.id));
      update();
    },
    (action) => events.push(action),
  );
  function update() {
    render(
      dashboardMetrics(data),
      dashboardControls(data, selected, scenario === 'busy', scenario !== 'denied'),
    );
  }
  function setScenario(value: Scenario) {
    scenario = value;
    data = fixture(value === 'empty');
    selected.clear();
    events.length = 0;
    if (value === 'all' || value === 'busy' || value === 'denied')
      data.tabs.forEach((tab) => selected.add(tab.id));
    if (value === 'partial') selected.add(1);
    if (value === 'held') selected.add(6);
    update();
  }
  Object.assign(globalThis, {
    renderDashboardSummary: setScenario,
    dashboardSummaryEvents: () => [...events],
  });
  setScenario('none');
}
