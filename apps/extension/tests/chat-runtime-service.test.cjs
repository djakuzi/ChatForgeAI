const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');
const vm = require('node:vm');

const source = [
  'src/app/domain/sessions/model.ts',
  'src/app/domain/chat/runtime/service.js',
]
  .map(readRuntimeSource)
  .join('\n');
const create = vm.runInNewContext(source + '\ncreateChatRuntimeService', { URL });

test('chat runtime discovers only valid ChatGPT tabs and preserves the title limit', async () => {
  const calls = [];
  const service = create({
    tabTool: {
      async query(filter) {
        calls.push(JSON.parse(JSON.stringify(filter)));
        return [
          { id: 1, url: 'https://chatgpt.com/c/valid/', title: 'x'.repeat(200) },
          { id: 2, url: 'https://chatgpt.com/' },
          { id: 3, url: 'https://example.com/c/valid' },
          { id: 4, url: 'https://chatgpt.com/settings' },
          { url: 'https://chatgpt.com/' },
        ];
      },
    },
  });
  const result = JSON.parse(JSON.stringify(await service.listTabs()));
  assert.deepEqual(calls, [{ url: 'https://chatgpt.com/*' }]);
  assert.deepEqual(result, [
    { id: 1, route: '/c/valid', title: 'x'.repeat(160) },
    { id: 2, route: '/', title: 'ChatGPT' },
  ]);
});

test('route validation reads the current tab each time and rejects stale routes', async () => {
  let tab = { id: 7, url: 'https://chatgpt.com/c/first' };
  const ids = [];
  const service = create({
    tabTool: {
      async get(id) {
        ids.push(id);
        return tab;
      },
    },
    inject: async () => {
      tab = { id: 7, url: 'https://chatgpt.com/c/other' };
    },
  });
  assert.equal(await service.requireRoute(7, '/c/first'), tab);
  await service.connect(7);
  await assert.rejects(service.requireRoute(7, '/c/first'), /чат изменился/);
  assert.deepEqual(ids, [7, 7]);
});

test('command transport preserves the message and response without implicit injection', async () => {
  const calls = [];
  const response = { mode: 'running' };
  const service = create({
    messaging: {
      async sendTab(id, message) {
        calls.push([id, JSON.parse(JSON.stringify(message))]);
        return response;
      },
    },
    inject: () => assert.fail('Unexpected injection'),
  });
  const extra = { expectedRoute: '/c/first', settings: { message: 'Continue' } };
  assert.equal(await service.send(7, 'START', extra), response);
  assert.deepEqual(calls, [[7, { type: 'START', ...extra }]]);
});

test('injection and transport errors propagate without retries', async () => {
  const failure = Error('Permission denied');
  const calls = [];
  const service = create({
    async inject(id) {
      calls.push(['inject', id]);
      throw failure;
    },
    messaging: {
      async sendTab(id) {
        calls.push(['send', id]);
        throw failure;
      },
    },
  });
  await assert.rejects(service.connect(7), (error) => error === failure);
  await assert.rejects(service.send(7, 'STOP'), (error) => error === failure);
  assert.deepEqual(calls, [
    ['inject', 7],
    ['send', 7],
  ]);
});

test('raw controller replies remain unchanged at the transport boundary', async () => {
  for (const response of [undefined, null, true, {}, { mode: 'unknown' }]) {
    const service = create({
      messaging: { sendTab: async () => response },
      inject: () => assert.fail('Unexpected injection'),
    });
    assert.equal(await service.send(7, 'SESSION_STATUS'), response);
  }
});
