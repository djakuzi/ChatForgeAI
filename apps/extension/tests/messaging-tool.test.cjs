const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = readRuntimeSource('src/core/platform/tool/messaging/index.ts');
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

test('classic messaging bridge supports reinjection without leaking module globals', async () => {
  const context = vm.createContext({});
  vm.runInContext(source, context);
  vm.runInContext(source, context);
  assert.equal(vm.runInContext('typeof exports', context), 'undefined');
  assert.equal(vm.runInContext('typeof require', context), 'undefined');
  const tool = vm.runInContext('ToolMessaging', context);
  assert.equal(await tool.create({ runtime: { sendMessage: async () => 7 } }).sendRuntime({}), 7);
});
