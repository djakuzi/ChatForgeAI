const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = [
  'src/core/platform/tool/alarms/adapters/chrome.adapter.js',
  'src/core/platform/tool/alarms/tool.js',
  'src/core/platform/tool/alarms/index.js',
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');
const { create } = vm.runInNewContext(source + '\nToolAlarms');

test('alarm tool preserves the name and deadline and schedules only once', async () => {
  const calls = [];
  const alarms = {
    async create(name, details) {
      assert.equal(this, alarms);
      calls.push([name, JSON.parse(JSON.stringify(details))]);
    },
    async clear(name) {
      assert.equal(this, alarms);
      calls.push(['clear', name]);
      return false;
    },
  };
  const tool = create({ alarms });
  await tool.scheduleOnce('queue', 123456);
  assert.equal(await tool.clear('queue'), false);
  assert.deepEqual(calls, [
    ['queue', { when: 123456 }],
    ['clear', 'queue'],
  ]);
});

test('alarm subscriptions retain the event and listener and support disposal', () => {
  const listeners = new Set();
  const onAlarm = {
    addListener: (listener) => listeners.add(listener),
    removeListener: (listener) => listeners.delete(listener),
  };
  const tool = create({ alarms: { onAlarm } });
  const calls = [];
  const listener = (event) => calls.push(event);
  const dispose = tool.onAlarm(listener);
  assert.ok(listeners.has(listener));
  const event = { name: 'queue', scheduledTime: 123456 };
  for (const callback of listeners) callback(event);
  assert.equal(calls[0], event);
  dispose();
  assert.equal(listeners.size, 0);
});

test('alarm scheduling and cancellation failures propagate without retry', async () => {
  const failure = Error('Alarm unavailable');
  let calls = 0;
  const fail = async () => {
    calls++;
    throw failure;
  };
  const tool = create({ alarms: { create: fail, clear: fail } });
  await assert.rejects(tool.scheduleOnce('queue', 123456), (error) => error === failure);
  await assert.rejects(tool.clear('queue'), (error) => error === failure);
  assert.equal(calls, 2);
});
