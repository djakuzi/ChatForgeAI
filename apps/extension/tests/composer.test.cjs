const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readRuntimeSource } = require('../scripts/runtime-source.cjs');

function setup() {
  let value = '';
  const editor = {};
  const selection = { removeAllRanges() {}, addRange() {} };
  const document = {
    activeElement: editor,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    execCommand(command, _unused, message) {
      if (command === 'insertText') value = message;
      if (command === 'delete') value = '';
    },
  };
  const context = vm.createContext({ document, window: { getSelection: () => selection } });
  vm.runInContext(readRuntimeSource('src/core/integrations/chatgpt/composer.ts'), context);
  const composer = context.createChatGptComposer({ visible: () => true, text: () => value });
  return {
    editor,
    composer,
    get value() {
      return value;
    },
    set value(text) {
      value = text;
    },
  };
}

test('removes its own unsent text without touching a user edit', () => {
  const f = setup();
  assert.equal(f.composer.insert(f.editor, 'Дальше').inserted, true);
  f.value = 'Мой черновик';
  f.composer.release(
    { phase: 'editing', inserted: true, userEdited: true, editor: f.editor },
    'Дальше',
  );
  assert.equal(f.value, 'Мой черновик');
  f.value = 'Дальше';
  f.composer.release(
    { phase: 'editing', inserted: true, userEdited: false, editor: f.editor },
    'Дальше',
  );
  assert.equal(f.value, '');
});
