const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = [
  'src/core/platform/tool/messaging/adapters/chrome.adapter.js',
  'src/core/platform/tool/messaging/tool.js',
  'src/core/platform/tool/messaging/index.js',
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');
const { create } = vm.runInNewContext(source + '\nToolMessaging');

test('runtime transport needs no tabs API and returns the original response', async () => {
  const request = { type: 'PRIVACY_ADMISSION', expectedRevision: 2 };
  const response = { ok: true, revision: 2 };
  const runtime = {
    async sendMessage(message) {
      assert.equal(this, runtime);
      assert.equal(message, request);
      return response;
    },
  };
  const tool = create({ runtime });
  assert.equal(await tool.sendRuntime(request), response);
});

test('tab transport preserves the argument count, options and message identity', async () => {
  const request = { type: 'PRIVACY_STOP' };
  const options = { frameId: 0 };
  const calls = [];
  const tabs = {
    async sendMessage(...args) {
      assert.equal(this, tabs);
      calls.push(args);
      return undefined;
    },
  };
  const tool = create({ tabs });
  assert.equal(await tool.sendTab(7, request), undefined);
  await tool.sendTab(8, request, options);
  assert.deepEqual(calls, [
    [7, request],
    [8, request, options],
  ]);
  assert.equal(calls[1][1], request);
  assert.equal(calls[1][2], options);
});

test('failed delivery is propagated without retry or fallback', async () => {
  const failure = Error('Receiving end does not exist');
  let calls = 0;
  const tool = create({
    tabs: {
      async sendMessage() {
        calls++;
        throw failure;
      },
    },
  });
  await assert.rejects(tool.sendTab(1, {}), (error) => error === failure);
  assert.equal(calls, 1);
});
