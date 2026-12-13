'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = [
  'src/core/platform/tool/messaging/adapters/chrome.adapter.js',
  'src/core/platform/tool/messaging/tool.js',
  'src/core/platform/tool/messaging/index.js',
  'src/app/domain/privacy/api/privacy-client.js',
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');
const create = vm.runInNewContext(source + '\ncreatePrivacyClient');

test('client binds a document to a single revision and halts exactly once', async () => {
  const messages = [];
  let revision = 2;
  let stops = 0;
  const client = create(
    {
      async sendMessage(message) {
        messages.push(JSON.parse(JSON.stringify(message)));
        return { ok: true, revision };
      },
    },
    () => stops++,
  );
  assert.equal(await client.check(), true);
  assert.equal(await client.check(), true);
  assert.deepEqual(messages[1], { type: 'PRIVACY_ADMISSION', expectedRevision: 2 });
  revision = 4;
  assert.equal(await client.check(), false);
  assert.equal(await client.check(), false);
  client.halt();
  assert.equal(stops, 1);
});

test('a revocation racing an admission reply cannot reopen the document', async () => {
  let resolve;
  let stops = 0;
  const client = create(
    { sendMessage: () => new Promise((done) => (resolve = done)) },
    () => stops++,
  );
  const pending = client.check();
  client.halt();
  resolve({ ok: true, revision: 1 });
  assert.equal(await pending, false);
  assert.equal(stops, 1);
});

test('malformed, denied or failed replies close admission', async () => {
  for (const reply of [
    undefined,
    null,
    true,
    { ok: false },
    { ok: true, revision: null },
    { ok: true, revision: '2' },
    { ok: true, revision: -1 },
    { ok: true, revision: 1.5 },
  ]) {
    const client = create({ sendMessage: async () => reply }, () => {});
    assert.equal(await client.check(), false);
  }
  const failed = create(
    {
      async sendMessage() {
        throw Error('worker unavailable');
      },
    },
    () => {},
  );
  assert.equal(await failed.check(), false);
});
