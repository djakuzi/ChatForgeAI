'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const {
  dashboardProfile,
  dashboardSettings,
  dashboardMode,
  dashboardName,
  dashboardControls,
  dashboardMetrics,
} = loadTestModule('src/app/dashboard/dashboard-presenter.ts');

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
