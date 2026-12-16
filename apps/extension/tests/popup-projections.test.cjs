'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { popupRunStatus } = loadTestModule('src/app/view/popup/status-presenter.ts', { Date });
const { popupChecks } = loadTestModule('src/app/view/popup/diagnostics-presenter.ts');
const { popupVisibleLogs, popupLogRow, popupLogText } = loadTestModule(
  'src/app/view/popup/journal-presenter.ts',
  { Date },
);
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

test('run projection uses one clock for delay and duration', () => {
  const view = popupRunStatus(
    status({
      mode: 'running',
      phase: 'Задержка перед продолжением',
      startedAt: 1000,
      deadlineAt: 61000,
      nextActionAt: 4500,
      iterations: 2,
    }),
    false,
    DEFAULTS,
    undefined,
    2000,
  );
  assert.equal(view.description, 'Следующая отправка через 3 сек.');
  assert.equal(view.time, 'Время: 0:00:01 · осталось 0:00:59');
  assert.equal(view.startHidden, true);
  assert.equal(view.progressValue, 2);
});

test('review and protected pause preserve start and resume restrictions', () => {
  const settings = { ...DEFAULTS, automationMode: 'smart' };
  const review = popupRunStatus(status({ smartReview: true }), false, settings);
  assert.equal(review.heading, 'Проверьте отправку');
  assert.equal(review.startDisabled, true);
  assert.equal(review.reviewHidden, false);
  const held = popupRunStatus(
    status({ mode: 'paused', smartHold: true, canResume: false, attemptUncertain: true }),
    false,
    settings,
  );
  assert.equal(held.pauseDisabled, true);
  assert.equal(held.pauseLabel, 'Продолжить');
  assert.equal(held.confidence, 'Ожидаем подтверждение отправки.');
});

test('diagnostic projection preserves state, text and icon without mutating checks', () => {
  const checks = [
    { state: 'ok', label: 'Страница', detail: 'Готово' },
    { state: 'bad', label: 'Поле', detail: 'Черновик' },
  ];
  const before = JSON.stringify(checks);
  const view = popupChecks(checks);
  assert.equal(view.summary, 'Проблем: 1');
  assert.equal(view.tone, 'warning');
  assert.equal(view.rows[1].detail, 'Черновик');
  assert.equal(view.rows[1].icon, 'ui-icon check-bad icon-alert');
  assert.equal(JSON.stringify(checks), before);
  assert.equal(popupChecks([]).summary, 'Нет данных');
});

test('journal projection bounds before filtering and copy uses visible order', () => {
  const logs = Array.from({ length: 60 }, (_, i) => ({
    time: i,
    message: 'Event ' + i,
    level: i === 0 || i === 59 ? 'warning' : 'info',
  }));
  const visible = popupVisibleLogs(logs, 'warning');
  assert.equal(visible.length, 1);
  assert.equal(visible[0].message, 'Event 59');
  assert.equal(popupLogRow(visible[0]).title, 'Предупреждение');
  assert.match(popupLogText(visible), /\[warning\] Event 59$/);
  assert.equal(popupVisibleLogs(logs, 'all').length, 40);
  assert.equal(logs[0].message, 'Event 0');
});
