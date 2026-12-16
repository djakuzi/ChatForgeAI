'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { orchestratorTaskList } = loadTestModule('src/app/view/orchestrator/task-list-presenter.ts');
const project = { id: 'p', name: 'Project', queuePaused: false };
const task = (id, state) => ({ id, projectId: 'p', title: id, state });

test('Orchestrator task list keeps pending order and reverses terminal history', () => {
  const tasks = [
    task('old', 'completed'),
    task('queued', 'queued'),
    task('new', 'cancelled'),
    task('failed', 'failed'),
  ];
  const view = orchestratorTaskList(project, tasks, 0, 'queued');
  assert.deepEqual(
    Array.from(view.rows, (row) => row.id),
    ['queued', 'failed', 'new', 'old'],
  );
  assert.deepEqual(
    Array.from(
      view.rows.filter((row) => row.selected),
      (row) => row.id,
    ),
    ['queued'],
  );
  assert.equal(view.rows[1].status, 'Ошибка');
  assert.equal(view.locked, true);
  assert.equal(view.startDisabled, true);
  assert.equal(view.summary, 'В очереди: 1 · Всего задач: 4');
  assert.deepEqual(
    tasks.map((item) => item.id),
    ['old', 'queued', 'new', 'failed'],
  );
});

test('Orchestrator task list preserves resume label and start admission', () => {
  const paused = { ...project, queuePaused: true };
  const view = orchestratorTaskList(paused, [task('q', 'queued')], 0);
  assert.equal(view.startLabel, 'Возобновить очередь');
  assert.equal(view.startDisabled, false);
  assert.equal(view.locked, true);
  assert.equal(view.summary, 'В очереди: 1 · Всего задач: 1 · Очередь приостановлена');
  const empty = orchestratorTaskList(project, [], 5);
  assert.equal(empty.locked, false);
  assert.equal(empty.startDisabled, true);
  assert.equal(empty.page, 0);
  assert.equal(empty.pageLabel, '1 / 1');
  assert.equal(empty.previousDisabled, true);
  assert.equal(empty.nextDisabled, true);
  assert.deepEqual(Array.from(empty.rows), []);
});

test('Orchestrator task list clamps the page after the history shrinks', () => {
  const tasks = Array.from({ length: 21 }, (_, index) => task(String(index), 'completed'));
  const view = orchestratorTaskList(project, tasks, 9);
  assert.equal(view.page, 1);
  assert.equal(view.pageLabel, '2 / 2');
  assert.equal(view.previousDisabled, false);
  assert.equal(view.nextDisabled, true);
  assert.deepEqual(
    Array.from(view.rows, (row) => row.id),
    ['0'],
  );
  assert.equal(orchestratorTaskList(project, tasks.slice(0, 20), 1).page, 0);
});
