const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

const source = readRuntimeSource('src/core/platform/tool/locking/index.ts');
const { createSerialExecutor } = vm.runInNewContext(source + '\nToolLocking', { Promise });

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

test('classic bridge does not leak CommonJS globals', async () => {
  const context = vm.createContext({ Promise });
  vm.runInContext(source, context);
  assert.equal(vm.runInContext('typeof exports', context), 'undefined');
  assert.equal(vm.runInContext('typeof require', context), 'undefined');
  assert.equal(await vm.runInContext('ToolLocking.createSerialExecutor()(() => 42)', context), 42);
});
