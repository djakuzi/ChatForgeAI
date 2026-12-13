const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = [
  'src/core/platform/tool/tabs/adapters/chrome.adapter.js',
  'src/core/platform/tool/tabs/tool.js',
  'src/core/platform/tool/tabs/index.js',
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');
const { create } = vm.runInNewContext(source + '\nToolTabs');

test('tab methods preserve arguments, receiver and result', async () => {
  const calls = [];
  const result = { id: 7 };
  const tabs = {};
  for (const name of ['get', 'query', 'create', 'update']) {
    tabs[name] = async function (...args) {
      assert.equal(this, tabs);
      calls.push([name, ...args]);
      return result;
    };
  }
  const tool = create({ tabs });
  const query = { active: true, currentWindow: true };
  const properties = { active: true };
  assert.equal(await tool.get(7), result);
  assert.equal(await tool.query(query), result);
  assert.equal(await tool.create(properties), result);
  assert.equal(await tool.update(7, properties), result);
  assert.deepEqual(calls, [
    ['get', 7],
    ['query', query],
    ['create', properties],
    ['update', 7, properties],
  ]);
});

test('subscriptions retain the original listener and support disposal', () => {
  for (const name of ['onCreated', 'onRemoved', 'onUpdated']) {
    const listeners = new Set();
    const event = {
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
    };
    const tool = create({ tabs: { [name]: event } });
    const calls = [];
    const listener = (...args) => calls.push(args);
    const dispose = tool[name](listener);
    assert.ok(listeners.has(listener));
    const args = [7, { status: 'loading' }, { id: 7 }];
    for (const callback of listeners) callback(...args);
    assert.deepEqual(calls, [args]);
    dispose();
    assert.equal(listeners.size, 0);
  }
});

test('tab lookup failures remain visible to the caller without fallback', async () => {
  const failure = Error('Tab not found');
  const tool = create({
    tabs: {
      async get() {
        throw failure;
      },
    },
  });
  await assert.rejects(tool.get(7), (error) => error === failure);
});
