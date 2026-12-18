import type { ChatGptComposer, ComposerAttempt, ComposerOptions, ComposerResult } from './type';

// Keep editor mutations in one place. Callers must validate the chat immediately before use.
export function createChatGptComposer({ visible, text }: ComposerOptions): ChatGptComposer {
  function selectContents(editor: HTMLElement, collapse: boolean) {
    const selection = window.getSelection();
    if (!selection || document.activeElement !== editor) return false;
    const range = document.createRange();
    range.selectNodeContents(editor);
    if (collapse) range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  function insert(editor: HTMLElement, message: string, replaceDraft = false): ComposerResult {
    if (!selectContents(editor, !replaceDraft)) return { inserted: false, reason: 'focus' };
    document.execCommand('insertText', false, message);
    return { inserted: text(editor) === message, reason: 'input' };
  }

  // Multiline contenteditable editors can render a single logical newline as
  // a paragraph boundary. Compare logical lines without collapsing whitespace.
  function matchesMultiline(editor: HTMLElement | null | undefined, message: string) {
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
          const br = child as Element;
          const placeholder =
            children.length === 1 ||
            (index === children.length - 1 && br.classList.contains('ProseMirror-trailingBreak'));
          if (!placeholder) line += '\n';
        } else return false;
      }
      lines.push(line);
    }
    return lines.join('\n') === message;
  }

  function release(attempt: ComposerAttempt | null | undefined, message: string | undefined) {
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
