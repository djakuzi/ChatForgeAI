const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = [
  'src/core/platform/tool/clipboard/adapters/web.adapter.js',
  'src/core/platform/tool/clipboard/tool.js',
  'src/core/platform/tool/clipboard/index.js',
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');
const { create } = vm.runInNewContext(source + '\nToolClipboard');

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
