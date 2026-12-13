const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = [
  'src/core/platform/tool/permissions/adapters/chrome.adapter.js',
  'src/core/platform/tool/permissions/tool.js',
  'src/core/platform/tool/permissions/index.js',
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');
const { create } = vm.runInNewContext(source + '\nToolPermissions');

test('permission request starts synchronously and preserves scope and denial', async () => {
  const scope = { origins: ['https://chatgpt.com/*'] };
  const calls = [];
  const permissions = {
    contains(input) {
      assert.equal(this, permissions);
      assert.equal(input, scope);
      calls.push('contains');
      return Promise.resolve(true);
    },
    request(input) {
      assert.equal(this, permissions);
      assert.equal(input, scope);
      calls.push('request');
      return Promise.resolve(false);
    },
  };
  const tool = create({ permissions });
  assert.equal(await tool.contains(scope), true);
  const pending = tool.request(scope);
  assert.deepEqual(calls, ['contains', 'request']);
  assert.equal(await pending, false);
  assert.deepEqual(calls, ['contains', 'request']);
});

test('permission listeners preserve payload and support disposal', () => {
  for (const name of ['onAdded', 'onRemoved']) {
    const listeners = new Set();
    const event = {
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
    };
    const tool = create({ permissions: { [name]: event } });
    const scope = { origins: ['https://chatgpt.com/*'] };
    const calls = [];
    const listener = (value) => calls.push(value);
    const dispose = tool[name](listener);
    assert.ok(listeners.has(listener));
    for (const callback of listeners) callback(scope);
    assert.equal(calls[0], scope);
    dispose();
    assert.equal(listeners.size, 0);
  }
});

test('request errors are propagated without retry', async () => {
  const failure = Error('User gesture required');
  let calls = 0;
  const tool = create({
    permissions: {
      async request() {
        calls++;
        throw failure;
      },
    },
  });
  await assert.rejects(tool.request({}), (error) => error === failure);
  assert.equal(calls, 1);
});
