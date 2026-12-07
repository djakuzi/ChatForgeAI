'use strict';

// Keep editor mutations in one place. Callers must validate the chat immediately before use.
function createChatGptComposer({ visible, text }) {
  function selectContents(editor, collapse) {
    const selection = window.getSelection();
    if (!selection || document.activeElement !== editor) return false;
    const range = document.createRange();
    range.selectNodeContents(editor);
    if (collapse) range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  function insert(editor, message) {
    if (!selectContents(editor, true)) return { inserted: false, reason: 'focus' };
    document.execCommand('insertText', false, message);
    return { inserted: text(editor) === message, reason: 'input' };
  }

  function release(attempt, message) {
    if (
      attempt?.phase !== 'editing' ||
      attempt.userEdited ||
      !attempt.inserted ||
      !visible(attempt.editor) ||
      text(attempt.editor) !== message
    )
      return;
    if (selectContents(attempt.editor, false)) document.execCommand('delete');
  }

  return { insert, release };
}
