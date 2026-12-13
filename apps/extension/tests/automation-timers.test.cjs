const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/app/domain/automation/runtime/timers.ts');
const createTimers = vm.runInNewContext(source + '\ncreateAutomationTimers');

function fixture() {
  let now = 100;
  let deadline = 200;
  let stopped = false;
  let nextId = 0;
  let refreshes = 0;
  let expirations = 0;
  const pending = new Map();
  const timers = createTimers({
    now: () => now,
    setTimer(callback, delay) {
      const id = ++nextId;
      pending.set(id, { callback, delay });
      return id;
    },
    clearTimer: (id) => pending.delete(id),
    getDeadline: () => deadline,
    isStopped: () => stopped,
    onExpire: () => expirations++,
    onRefresh: () => refreshes++,
  });
  return {
    timers,
    pending,
    setNow: (value) => (now = value),
    setDeadline: (value) => (deadline = value),
    stop: () => (stopped = true),
    refreshes: () => refreshes,
    expirations: () => expirations,
    fire(id) {
      const { callback } = pending.get(id);
      pending.delete(id);
      callback();
    },
  };
}

test('observation schedule deduplicates, replaces and clears before callback', () => {
  const f = fixture();
  f.timers.schedule(150);
  f.timers.schedule(150);
  assert.deepEqual([...f.pending.keys()], [1]);
  f.timers.schedule(160);
  assert.deepEqual([...f.pending.keys()], [2]);
  assert.equal(f.pending.get(2).delay, 60);
  assert.equal(f.timers.scheduledAt(), 160);
  f.fire(2);
  assert.equal(f.timers.scheduledAt(), null);
  assert.equal(f.refreshes(), 1);
});

test('clearing observation on pause leaves the absolute deadline armed', () => {
  const f = fixture();
  f.timers.armDeadline();
  f.timers.schedule(150);
  f.timers.clock();
  assert.deepEqual([...f.pending.keys()], [1]);
  assert.equal(f.timers.scheduledAt(), null);
  f.setNow(200);
  f.fire(1);
  assert.equal(f.expirations(), 1);
  assert.equal(f.refreshes(), 0);
});

test('early deadline callback rearms against the absolute time, including restored deadline', () => {
  const f = fixture();
  f.timers.armDeadline();
  f.setNow(120);
  f.fire(1);
  assert.equal(f.pending.get(2).delay, 80);
  f.setDeadline(110);
  f.timers.armDeadline();
  assert.deepEqual([...f.pending.keys()], [3]);
  assert.equal(f.pending.get(3).delay, 0);
  assert.equal(f.timers.timeExpired(), true);
  assert.equal(f.expirations(), 1);
});

test('stop cancels both timers; stopped and unlimited runs do not arm a deadline', () => {
  const f = fixture();
  f.timers.armDeadline();
  f.timers.schedule(90);
  assert.equal(f.pending.get(2).delay, 0);
  f.stop();
  f.timers.clearDeadline();
  f.timers.clock();
  f.timers.armDeadline();
  assert.equal(f.pending.size, 0);
  f.setDeadline(null);
  assert.equal(f.timers.timeExpired(), false);
  assert.equal(f.expirations(), 0);
});
