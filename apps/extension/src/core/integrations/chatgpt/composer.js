'use strict';

// Keep editor mutations in one place. Callers must validate the chat immediately before use.
/**
 * @param {import('./type').ComposerOptions} options
 * @returns {import('./type').ChatGptComposer}
 */
function createChatGptComposer({ visible, text }) {
  /**
   * @param {HTMLElement} editor
   * @param {boolean} collapse
   */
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

  /**
   * @param {HTMLElement} editor
   * @param {string} message
   * @returns {import('./type').ComposerResult}
   */
  function insert(editor, message) {
    if (!selectContents(editor, true)) return { inserted: false, reason: 'focus' };
    document.execCommand('insertText', false, message);
    return { inserted: text(editor) === message, reason: 'input' };
  }

  // Multiline contenteditable editors can render a single logical newline as
  // a paragraph boundary. Compare logical lines without collapsing whitespace.
  /**
   * @param {HTMLElement | null | undefined} editor
   * @param {string} message
   */
  function matchesMultiline(editor, message) {
    if (
      !editor ||
      editor.querySelector(
        '[contenteditable="false"], img, video, audio, [data-type="mention"], [hidden], [inert]',
      )
    )
      return false;
    if (editor.innerText === message) return true;
    const blocks = Array.from(editor.childNodes);
    if (
      !blocks.length ||
      !blocks.every((node) => ['P', 'DIV'].includes(node.nodeName) && visible(node))
    )
      return false;
    const lines = [];
    for (const block of blocks) {
      let line = '';
      const children = Array.from(block.childNodes);
      for (const [index, child] of children.entries()) {
        if (child.nodeType === 3) line += child.nodeValue;
        else if (child.nodeName === 'BR') {
          const br = /** @type {Element} */ (child);
          const placeholder =
            children.length === 1 ||
            (index === children.length - 1 &&
              br.classList.contains('ProseMirror-trailingBreak'));
          if (!placeholder) line += '\n';
        } else return false;
      }
      lines.push(line);
    }
    return lines.join('\n') === message;
  }

  /**
   * @param {import('./type').ComposerAttempt | null | undefined} attempt
   * @param {string | undefined} message
   */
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

  return { insert, release, matchesMultiline };
}
