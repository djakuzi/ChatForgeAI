const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTestModule } = require('./helpers/load-test-module.cjs');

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
  const { createChatGptComposer } = loadTestModule('src/core/integrations/chatgpt/composer.ts', {
    document,
    window: { getSelection: () => selection },
  });
  const composer = createChatGptComposer({ visible: () => true, text: () => value });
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

test('composer can replace a selected draft', () => {
  const f = setup();
  f.value = 'user draft';
  assert.equal(f.composer.insert(f.editor, 'next', true).inserted, true);
  assert.equal(f.value, 'next');
});
