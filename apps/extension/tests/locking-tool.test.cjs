const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { ToolLocking, createSerialExecutor } = loadTestModule(
  'src/core/platform/tool/locking/index.ts',
  { Promise },
);

test('serial executor runs operations in submission order and returns values', async () => {
  const execute = createSerialExecutor();
  const events = [];
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const first = execute(async () => {
    events.push('first');
    await gate;
    events.push('finished');
    return 1;
  });
  const second = execute(() => {
    events.push('second');
    return 2;
  });
  await Promise.resolve();
  assert.deepEqual(events, ['first']);
  release();
  assert.deepEqual(await Promise.all([first, second]), [1, 2]);
  assert.deepEqual(events, ['first', 'finished', 'second']);
});

test('serial executor propagates errors without poisoning subsequent work', async () => {
  const execute = createSerialExecutor();
  const error = Error('rejected operation');
  const first = execute(() => {
    throw error;
  });
  const second = execute(async () => {
    throw error;
  });
  const third = execute(() => 'recovered');
  await assert.rejects(first, (value) => value === error);
  await assert.rejects(second, (value) => value === error);
  assert.equal(await third, 'recovered');
});

test('separate executors do not share a queue', async () => {
  const lease = createSerialExecutor();
  const manager = createSerialExecutor();
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const pending = lease(() => gate);
  try {
    assert.equal(await manager(() => 'independent'), 'independent');
  } finally {
    release();
    await pending;
  }
});

test('locking module exposes the same executor factory through its public API', async () => {
  assert.equal(ToolLocking.createSerialExecutor, createSerialExecutor);
  assert.ok(Object.isFrozen(ToolLocking));
  assert.equal(await ToolLocking.createSerialExecutor()(() => 42), 42);
});
