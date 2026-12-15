'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const {
  dashboardCard,
  dashboardProfile,
  dashboardSettings,
  dashboardMode,
  dashboardName,
  dashboardControls,
  dashboardMetrics,
  dashboardHistory,
  dashboardSavedChats,
} = loadTestModule('src/app/view/dashboard/dashboard-presenter.ts');

function fixture() {
  return {
    tabs: [
      { id: 1, route: '/c/ready', title: 'Ready' },
      { id: 2, route: '/c/active', title: 'Active' },
      { id: 3, route: '/c/held', title: 'Held' },
      { id: 4, route: '/c/queue', title: 'Queued' },
      { id: 5, route: '/c/done', title: 'Done' },
    ],
    sessions: {
      2: { mode: 'starting', route: '/c/active' },
      3: { mode: 'paused', route: '/c/held', smartHold: true, canResume: false },
      4: { mode: 'stopped', route: '/c/queue' },
      5: { mode: 'stopped', route: '/c/done', stateCode: 'completed' },
    },
    queue: [{ id: 4 }],
    profiles: {},
    tempProfiles: {},
    settings: { message: 'Global' },
    config: { limit: 3, stagger: 2000 },
  };
}

test('dashboard queue, stale routes and legacy completion preserve priority', () => {
  const data = fixture();
  assert.equal(dashboardMode(data, data.tabs[3]), 'queued');
  assert.equal(dashboardMode(data, data.tabs[4]), 'complete');
  data.sessions[5].route = '/c/old';
  assert.equal(dashboardMode(data, data.tabs[4]), 'ready');
  data.sessions[2].route = '/c/old';
  assert.equal(dashboardMode(data, data.tabs[1]), 'starting');
  data.sessions[5] = { mode: 'stopped', route: '/c/done', reason: 'Найдено стоп-слово' };
  assert.equal(dashboardMode(data, data.tabs[4]), 'complete');
});

test('dashboard profile resolution rejects stale temporary routes', () => {
  const data = fixture();
  const tab = { id: 6, route: '/', title: 'New chat' };
  data.tempProfiles['tab:6'] = { route: '/g/old', name: 'Old', settings: { message: 'Old' } };
  assert.equal(dashboardProfile(data, tab), undefined);
  assert.equal(dashboardSettings(data, tab).message, 'Global');
  data.tempProfiles['tab:6'].route = '/';
  assert.equal(dashboardName(data, tab), 'Old');
  assert.equal(dashboardSettings(data, tab).message, 'Old');
});

test('dashboard grouped controls respect selection, hold, permission and busy state', () => {
  const data = fixture();
  const selected = new Set([1, 3, 4, 99]);
  let controls = dashboardControls(data, selected, false, true);
  assert.equal(controls.selectIndeterminate, true);
  assert.equal(controls.startDisabled, false);
  assert.equal(controls.resumeDisabled, true);
  assert.equal(controls.stopDisabled, false);
  data.sessions[3].canResume = true;
  controls = dashboardControls(data, selected, false, false);
  assert.equal(controls.startDisabled, true);
  assert.equal(controls.resumeDisabled, false);
  controls = dashboardControls(data, selected, true, true);
  assert.equal(controls.startDisabled, true);
  assert.equal(controls.resumeDisabled, true);
  assert.equal(controls.stopAllDisabled, true);
});

test('dashboard metrics count starting as running and queued only once', () => {
  const metrics = dashboardMetrics(fixture());
  assert.equal(metrics.total, 5);
  assert.equal(metrics.running, 1);
  assert.equal(metrics.paused, 1);
  assert.equal(metrics.queued, 1);
  assert.equal(metrics.capacity, 'Занято 2 из 3 слотов');
  assert.equal(metrics.emptyHidden, true);
});

test('dashboard card preserves historical counts and next-run settings', () => {
  const settings = {
    automationMode: 'classic',
    message: 'Next',
    delay: 2000,
    stopWord: 'Done',
    maxIterations: 8,
  };
  const session = { iterations: 7, maxIterations: 5 };
  const stopped = dashboardCard('stopped', settings, session, false, true);
  assert.equal(stopped.count, 7);
  assert.equal(stopped.max, 5);
  assert.equal(stopped.progress, 5);
  assert.equal(stopped.parameters, 'Следующий запуск: Next · 2 сек. · Done');
  const queued = dashboardCard('queued', settings, session, false, true);
  assert.equal(queued.count, 0);
  assert.equal(queued.max, 8);
  assert.equal(queued.detail, 'Ожидает свободный слот.');
});

test('dashboard card recovery overrides waiting but preserves uncertainty and deadline', () => {
  const dueAt = 1700000000000;
  const settings = { automationMode: 'smart', maxIterations: 8 };
  const session = {
    smartWaiting: { dueAt, check: 1, limit: 3 },
    technicalRecovery: { dueAt, check: 2, limit: 4, reason: 'Retry' },
    attemptUncertain: true,
    deadlineAt: dueAt,
  };
  const view = dashboardCard('running', settings, session, false, true);
  const time = new Date(dueAt).toLocaleTimeString('ru-RU', { hour12: false });
  assert.equal(
    view.detail,
    'Retry · проверка 2/4 в ' +
      time +
      ' Отправка не подтверждена; проверьте чат через Popup. · до ' +
      new Date(dueAt).toLocaleTimeString(),
  );
  assert.equal(view.parameters, 'Следующий запуск: Smart Task · 8 отправок');
});

test('dashboard card commands preserve permission, Smart hold and busy restrictions', () => {
  const settings = { automationMode: 'smart', maxIterations: 8 };
  const card = (state, session, busy = false, permission = true) =>
    dashboardCard(state, settings, session, busy, permission);
  assert.equal(card('ready', undefined, false, false).primaryDisabled, true);
  assert.equal(card('running', undefined, false, false).primaryAction, 'PAUSE');
  assert.equal(card('running', undefined, false, false).primaryDisabled, false);
  assert.equal(card('paused', { smartHold: true }).primaryDisabled, true);
  assert.equal(card('paused', { smartHold: true, canResume: true }).primaryAction, 'RESUME');
  assert.equal(card('starting').primaryDisabled, true);
  assert.equal(card('queued').stopDisabled, false);
  assert.equal(card('queued', undefined, true).stopDisabled, true);
});

test('dashboard history retains outcomes, time, counts and original order', () => {
  const startedAt = 1700000000000;
  const endedAt = startedAt + 5000;
  const history = [
    { startedAt, endedAt, iterations: 3, stateCode: 'completed', reason: 'Done' },
    { endedAt, iterations: 2, attemptUncertain: true, recoveryChecks: 1, reason: 'Check' },
    { endedAt, iterations: 1, stopCode: 'iteration_limit', reason: 'Limit' },
  ];
  const view = dashboardHistory(history);
  assert.equal(view.stats.completed, 1);
  assert.equal(view.stats.attention, 1);
  assert.equal(view.stats.limit, 1);
  assert.equal(view.stats.timed, 1);
  assert.equal(
    view.summary,
    'Подтверждённых отправок: 6 · Прочие остановки: 0 · Проверок восстановления: 1 · Суммарное время: 0:00:05 (1 запусков)',
  );
  assert.equal(
    view.entries[0],
    new Date(endedAt).toLocaleString() + ' · 3 отправок · 0:00:05 · Done',
  );
  assert.match(view.entries[1], /2 отправок · Check$/);
  assert.match(view.entries[2], /1 отправок · Limit$/);
});

test('dashboard history retains empty state and untimed summary', () => {
  const view = dashboardHistory([]);
  assert.equal(view.stats.total, 0);
  assert.deepEqual(structuredClone(view.entries), ['Завершённых запусков пока нет.']);
  assert.match(view.summary, /Суммарное время: нет данных$/);
});

test('dashboard saved chats preserve canonical keys, route and encoded fallback', () => {
  const profiles = {
    'tab:1': { name: 'Temporary', route: '/' },
    'chat:123456789': { name: '', route: '' },
    'chat:some/id': { name: '', route: '' },
    'chat:custom': { name: 'Custom', route: '/g/example/c/custom' },
  };
  // VM-created records have different prototypes from host records.
  assert.deepEqual(structuredClone(dashboardSavedChats(profiles)), [
    {
      key: 'chat:123456789',
      name: 'Чат 12345678',
      url: 'https://chatgpt.com/c/123456789',
    },
    { key: 'chat:some/id', name: 'Чат some/id', url: 'https://chatgpt.com/c/some%2Fid' },
    { key: 'chat:custom', name: 'Custom', url: 'https://chatgpt.com/g/example/c/custom' },
  ]);
  assert.deepEqual(structuredClone(dashboardSavedChats({})), []);
});
