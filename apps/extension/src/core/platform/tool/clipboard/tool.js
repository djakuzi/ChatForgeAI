'use strict';

// The caller owns consent, user activation, text selection and error presentation.
/**
 * @param {import('./type').ClipboardTool} adapter
 * @returns {import('./type').ClipboardTool}
 */
function createClipboardTool(adapter) {
  return Object.freeze({
    writeText: (text) => adapter.writeText(text),
  });
}
