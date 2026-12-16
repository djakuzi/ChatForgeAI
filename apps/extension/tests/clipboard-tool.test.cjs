const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

const { ToolClipboard } = loadTestModule('src/core/platform/tool/clipboard/index.ts');
const { create } = ToolClipboard;

test('clipboard write begins synchronously and preserves the exact text and receiver', async () => {
  const calls = [];
  const clipboard = {
    writeText(text) {
      assert.equal(this, clipboard);
      calls.push(text);
      return Promise.resolve();
    },
  };
  const tool = create({ clipboard });
  const text = 'first line\nВторая строка';
  const pending = tool.writeText(text);
  assert.deepEqual(calls, [text]);
  await pending;
  assert.equal(tool.readText, undefined);
});

test('clipboard denial is propagated without retry or fallback', async () => {
  const failure = Error('Clipboard permission denied');
  let calls = 0;
  const tool = create({
    clipboard: {
      async writeText() {
        calls++;
        throw failure;
      },
    },
  });
  await assert.rejects(tool.writeText('text'), (error) => error === failure);
  assert.equal(calls, 1);
});

test('missing clipboard remains an error for the caller to handle', () => {
  const tool = create({});
  assert.throws(() => tool.writeText('text'), /writeText/);
});
