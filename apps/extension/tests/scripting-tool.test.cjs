const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = [
  'src/core/platform/tool/scripting/adapters/chrome.adapter.js',
  'src/core/platform/tool/scripting/tool.js',
  'src/core/platform/tool/scripting/index.js',
  'src/app/domain/chat/runtime/content-script.js',
]
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n');
const { tool, inject } = vm.runInNewContext(
  source + '\n({ tool: ToolScripting, inject: injectChatContent })',
);

test('scripting tool forwards the exact injection details and result', async () => {
  const details = { target: { tabId: 7, frameIds: [0] }, files: ['example.js'] };
  const result = [{ frameId: 0, result: true }];
  const scripting = {
    async executeScript(input) {
      assert.equal(this, scripting);
      assert.equal(input, details);
      return result;
    },
  };
  assert.equal(await tool.create({ scripting }).executeScript(details), result);
});

test('ChatGPT injection uses the existing file order and fresh arguments', async () => {
  const calls = [];
  const api = {
    scripting: {
      async executeScript(details) {
        calls.push(JSON.parse(JSON.stringify(details)));
        details.files.push('changed.js');
      },
    },
  };
  await inject(api, 7);
  await inject(api, 8);
  assert.deepEqual(calls, [
    { target: { tabId: 7 }, files: ['settings.js', 'content.js'] },
    { target: { tabId: 8 }, files: ['settings.js', 'content.js'] },
  ]);
});

test('failed injection is not retried by the transport or chat helper', async () => {
  const failure = Error('Permission denied');
  let calls = 0;
  const api = {
    scripting: {
      async executeScript() {
        calls++;
        throw failure;
      },
    },
  };
  await assert.rejects(inject(api, 7), (error) => error === failure);
  assert.equal(calls, 1);
});
