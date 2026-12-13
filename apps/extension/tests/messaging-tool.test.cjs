const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { ToolMessaging } = loadTestModule('src/core/platform/tool/messaging/index.ts');
const { create } = ToolMessaging;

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

test('module messaging factories remain isolated and preserve the public API', async () => {
  const other = loadTestModule('src/core/platform/tool/messaging/index.ts').ToolMessaging;
  assert.notEqual(other, ToolMessaging);
  assert.ok(Object.isFrozen(ToolMessaging));
  assert.equal(await create({ runtime: { sendMessage: async () => 7 } }).sendRuntime({}), 7);
  assert.equal(await other.create({ runtime: { sendMessage: async () => 8 } }).sendRuntime({}), 8);
});
