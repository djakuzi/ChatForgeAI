import { dashboardCard } from '../../../src/app/dashboard/dashboard-presenter';
import { DEFAULTS } from '../../../src/app/domain/settings/settings';
import type { CardMode } from '../../../src/app/dashboard/dashboard-presenter';
import type { ManagerSession } from '../../../src/app/domain/sessions/type';

export type CardRow = ReturnType<typeof dashboardCard> & {
  id: number;
  name: string;
  mode: CardMode;
  selected: boolean;
};

export type CardAction = 'START' | 'PAUSE' | 'RESUME' | 'STOP' | 'EDIT' | 'LOG' | 'OPEN';

export function fixtureRows(busy = false, permission = true): CardRow[] {
  const modes: CardMode[] = [
    'ready',
    'queued',
    'starting',
    'running',
    'paused',
    'stopped',
    'complete',
  ];
  return modes.map((mode, index) => {
    const session = {
      iterations: 3,
      maxIterations: 7,
      reason: mode === 'paused' ? 'Требуется проверка' : '',
      smartHold: mode === 'paused',
      canResume: false,
      attemptUncertain: mode === 'running',
    } as ManagerSession;
    const settings = { ...DEFAULTS, maxIterations: 20 };
    return {
      ...dashboardCard(mode, settings, session, busy, permission),
      id: index + 1,
      name: mode === 'running' ? 'Длинное название задачи для проверки переноса строки' : mode,
      mode,
      selected: index === 1,
    };
  });
}

export type FixtureView = {
  render: (rows: CardRow[]) => void;
};

export function mountFixture(createView: (record: (event: string) => void) => FixtureView) {
  const events: string[] = [];
  const view = createView((event) => events.push(event));
  Object.assign(globalThis, {
    renderDashboardFixture(busy = false, permission = true) {
      events.length = 0;
      view.render(fixtureRows(busy, permission));
    },
    dashboardFixtureEvents() {
      return [...events];
    },
  });
  view.render(fixtureRows());
}
