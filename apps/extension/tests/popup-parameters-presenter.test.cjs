'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { popupParameters } = loadTestModule('src/app/view/popup/parameters-presenter.ts');
const { DEFAULTS } = loadTestModule('src/app/domain/settings/settings.ts');

function status(overrides = {}) {
  return {
    mode: 'stopped',
    reason: null,
    checks: [],
    iterations: 0,
    maxIterations: 20,
    ...overrides,
  };
}

test('parameter projection preserves Classic labels and units', () => {
  const view = popupParameters(status(), {
    ...DEFAULTS,
    message: 'Continue',
    stopWord: 'DONE',
    delay: 2500,
    maxIterations: 42,
    maxRunMinutes: 0,
  });
  assert.equal(view.message, 'Continue');
  assert.equal(view.stop, 'DONE');
  assert.equal(view.stopLabel, 'Стоп-слово');
  assert.equal(view.delay, '2.5 сек.');
  assert.equal(view.limit, '42 отправок');
  assert.equal(view.timeHidden, true);
  assert.equal(view.timeLimit, 'Без ограничения');
});

test('active run projects the snapshot and controller limit rather than saved settings', () => {
  const view = popupParameters(
    status({
      mode: 'running',
      maxIterations: 7,
      settings: {
        automationMode: 'smart',
        smartStrategy: 'contextual',
        smartContinuation: 'Snapshot continuation',
        smartCompletedMarker: 'DONE',
        smartDisabledMarkers: [],
        maxRunMinutes: 15,
      },
    }),
    { ...DEFAULTS, maxIterations: 99, smartCompletedMarker: 'NEW' },
  );
  assert.equal(view.message, 'Snapshot continuation');
  assert.equal(view.stop, 'DONE');
  assert.equal(view.stopLabel, 'Маркер завершения');
  assert.equal(view.limit, '7 отправок');
  assert.equal(view.timeHidden, false);
  assert.equal(view.timeLimit, '15 мин.');
});

test('disabled completion marker is represented without altering settings', () => {
  const settings = {
    ...DEFAULTS,
    automationMode: 'smart',
    smartDisabledMarkers: ['TASK_COMPLETED'],
  };
  const before = JSON.stringify(settings);
  assert.equal(popupParameters(status(), settings).stop, 'Отключён');
  assert.equal(JSON.stringify(settings), before);
});
