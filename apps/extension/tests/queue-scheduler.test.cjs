const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/sessions/model.ts',
  'src/app/domain/sessions/runtime/queue-scheduler.js',
]
  .map(readRuntimeSource)
  .join('\n');

function fixture() {
  let timer;
  let denied = false;
  let stopping = false;
  let configReads = 0;
  let due = 0;
  const calls = [];
  const create = vm.runInNewContext(source + '\ncreateManagerQueueScheduler', {
    Date: { now: () => 1000 },
    setTimeout(fn, delay) {
      timer = fn;
      calls.push(['timer', delay]);
      return 1;
    },
    clearTimeout() {
      timer = null;
    },
  });
  const scheduler = create({
    alarmTool: {
      async clear(name) {
        calls.push(['clear', name]);
      },
      async scheduleOnce(name, when) {
        calls.push(['alarm', name, when]);
      },
    },
    async getConfig() {
      configReads++;
      return { limit: 1 };
    },
    isStopping: () => stopping,
    authorize: async () => !denied,
    onDue: () => due++,
  });
  return {
    scheduler,
    calls,
    configReads: () => configReads,
    due: () => due,
    timer: () => timer,
    deny: () => (denied = true),
    stop: () => (stopping = true),
  };
}

const pending = { queue: [{ id: 1 }], sessions: {}, nextAt: 1500 };

test('scheduler arms a short timer and one-shot alarm without duplicate rearming', async () => {
  const f = fixture();
  await f.scheduler.arm(pending);
  assert.deepEqual(f.calls, [
    ['clear', 'multi-chat-queue'],
    ['alarm', 'multi-chat-queue', 31000],
    ['timer', 500],
  ]);
  await f.scheduler.arm(pending);
  assert.equal(f.calls.length, 3);
  f.scheduler.onAlarm({ name: 'other' });
  assert.equal(f.due(), 0);
  assert.equal(typeof f.timer(), 'function');
  f.scheduler.onAlarm({ name: 'multi-chat-queue' });
  assert.equal(f.timer(), null);
  assert.equal(f.due(), 1);
});

test('queue capacity and empty queue preserve the alarm cleanup policy', async () => {
  const f = fixture();
  await f.scheduler.arm({ ...pending, sessions: { 2: { mode: 'running' } } });
  assert.deepEqual(f.calls, [['clear', 'multi-chat-queue']]);
  await f.scheduler.arm({ ...pending, queue: [] });
  assert.equal(f.calls.length, 1);
  assert.equal(f.configReads(), 1);
});

test('denial and stopping prevent rearming, cancellation clears both schedules', async () => {
  const f = fixture();
  await f.scheduler.arm(pending);
  f.deny();
  await f.scheduler.arm({ ...pending, nextAt: 2000 });
  assert.equal(f.calls.length, 3);
  await f.scheduler.cancel();
  assert.equal(f.timer(), null);
  assert.deepEqual(f.calls.at(-1), ['clear', 'multi-chat-queue']);
  const stopped = fixture();
  stopped.stop();
  await stopped.scheduler.arm(pending);
  assert.equal(stopped.calls.length, 0);
  assert.equal(stopped.configReads(), 0);
});

test('local timer notifies the manager once and permits a later rearm', async () => {
  const f = fixture();
  await f.scheduler.arm(pending);
  const fire = f.timer();
  fire();
  assert.equal(f.due(), 1);
  await f.scheduler.arm(pending);
  assert.equal(f.calls.length, 6);
});
