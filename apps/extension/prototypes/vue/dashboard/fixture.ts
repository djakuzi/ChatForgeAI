import { dashboardCard } from '../../../src/app/view/dashboard/dashboard-presenter';
import { DEFAULTS } from '../../../src/app/domain/settings/settings';
import type { CardMode } from '../../../src/app/view/dashboard/dashboard-presenter';
import type { ManagerSession } from '../../../src/app/domain/sessions/type';
import type { CardRow } from '../../../src/app/view/dashboard/ui/card.type';
import type { DashboardViewMount } from '../../../src/app/view/dashboard/ui/dashboard-view.type';
import {
  dashboardControls,
  dashboardMetrics,
} from '../../../src/app/view/dashboard/dashboard-presenter';
import { mountHistoryFixture } from './history-fixture';
import { createSummaryScenario, type SummaryScenario } from './summary-fixture';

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

export function mountFixture(mountView: DashboardViewMount) {
  const events: string[] = [];
  const historyEvents: string[] = [];
  let scenario = createSummaryScenario('none');
  let view!: ReturnType<DashboardViewMount>;

  function renderSummary() {
    view.renderSummary(
      dashboardMetrics(scenario.data),
      dashboardControls(scenario.data, scenario.selected, scenario.busy, scenario.permission),
    );
  }

  view = mountView(
    {
      cards: document.querySelector('#chat-list')!,
      metrics: document.querySelector('.manager-metrics[aria-label="Сводка"]')!,
      toolbar: document.querySelector('.manager-toolbar')!,
      history: {
        historyList: document.querySelector('#history-list')!,
        historyMetrics: document.querySelector(
          '.manager-metrics[aria-label="Статистика сохранённых запусков"]',
        )!,
        historySummary: document.querySelector('#history-summary')!,
        savedChats: document.querySelector('#saved-chats')!,
      },
    },
    {
      onCardAction: (id, action) => events.push(id + ':' + action),
      onCardSelect: (id, checked) => events.push(id + ':select:' + checked),
      onSelectAll: (checked) => {
        events.push('select:' + checked);
        scenario.selected.clear();
        if (checked) scenario.data.tabs.forEach((tab) => scenario.selected.add(tab.id));
        renderSummary();
      },
      onGroupAction: (action) => events.push(action),
      onSavedChatOpen: (url) => historyEvents.push('open:' + url),
      onSavedChatForget: (key) => historyEvents.push('forget:' + key),
    },
  );

  function setSummaryScenario(value: SummaryScenario) {
    scenario = createSummaryScenario(value);
    events.length = 0;
    renderSummary();
  }

  Object.assign(globalThis, {
    renderDashboardFixture(busy = false, permission = true) {
      events.length = 0;
      view.renderCards(fixtureRows(busy, permission));
    },
    dashboardFixtureEvents() {
      return [...events];
    },
    renderDashboardSummary: setSummaryScenario,
    dashboardSummaryEvents() {
      return [...events];
    },
  });
  view.renderCards(fixtureRows());
  setSummaryScenario('none');
  mountHistoryFixture(view, historyEvents);
}
