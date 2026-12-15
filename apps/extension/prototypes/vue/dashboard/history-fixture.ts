import {
  dashboardHistory,
  dashboardSavedChats,
  type DashboardState,
} from '../../../src/app/dashboard/dashboard-presenter';
import type { ManagerSession } from '../../../src/app/domain/sessions/type';
import { createSummaryScenario } from './summary-fixture';

export type HistoryScenario = 'empty' | 'normal' | 'saved' | 'long';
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

function entry(id: number, outcome: 'completed' | 'limit' | 'attention'): ManagerSession {
  const startedAt = Date.UTC(2025, 0, 1, 12, 0) + id * 60000;
  const duration = ((id % 4) + 1) * 60000;
  return {
    mode: 'stopped',
    phase: 'finished',
    stateCode: outcome,
    stopCode:
      outcome === 'completed' ? 'completed' : outcome === 'limit' ? 'iteration_limit' : null,
    startedAt,
    endedAt: startedAt + duration,
    deadlineAt: null,
    nextActionAt: null,
    recoveryChecks: id % 3,
    reason:
      outcome === 'completed'
        ? 'Smart Task: задача завершена'
        : outcome === 'limit'
          ? 'Достигнут лимит итераций'
          : 'Требуется проверка результата',
    route: '/c/history-' + id,
    iterations: (id % 5) + 1,
    maxIterations: 20,
    attemptUncertain: outcome === 'attention',
    instanceId: 'history-fixture-' + id,
    reportSequence: id + 1,
  } as ManagerSession;
}

export function createHistoryScenario(value: HistoryScenario): DashboardState {
  const data = createSummaryScenario('none').data;
  const count = value === 'empty' ? 0 : value === 'long' ? 36 : 3;
  data.history = Array.from({ length: count }, (_, index) =>
    entry(index + 1, index % 3 === 0 ? 'completed' : index % 3 === 1 ? 'limit' : 'attention'),
  );
  const savedCount = value === 'saved' ? 3 : value === 'long' ? 12 : 0;
  data.profiles = Object.fromEntries(
    Array.from({ length: savedCount }, (_, index) => {
      const id = index + 1;
      return [
        'chat:saved-' + id,
        {
          name:
            id === 1
              ? 'Сохранённый рабочий чат'
              : id === 2
                ? 'Длинное название чата для проверки переноса строки в карточке'
                : 'Чат ' + id,
          route: '/c/saved-' + id,
          settings: null,
        },
      ];
    }),
  ) as DashboardState['profiles'];
  return data;
}

export function mountHistoryFixture(mountHistory: HistoryMount) {
  const events: string[] = [];
  let data = createHistoryScenario('normal');
  const view = mountHistory(
    {
      historyList: document.querySelector('#history-list')!,
      historyMetrics: document.querySelector(
        '.manager-metrics[aria-label="Статистика сохранённых запусков"]',
      )!,
      historySummary: document.querySelector('#history-summary')!,
      savedChats: document.querySelector('#saved-chats')!,
    },
    (url) => events.push('open:' + url),
    (key) => events.push('forget:' + key),
  );
  function render() {
    view.render(dashboardHistory(data.history), dashboardSavedChats(data.profiles));
  }
  function setScenario(value: HistoryScenario) {
    data = createHistoryScenario(value);
    events.length = 0;
    render();
  }
  Object.assign(globalThis, {
    renderDashboardHistory: setScenario,
    dashboardHistoryEvents: () => [...events],
  });
  setScenario('normal');
}
