'use strict';

// The caller owns consent, user activation, text selection and error presentation.
function createClipboardTool(adapter) {
  return Object.freeze({
    writeText: (text) => adapter.writeText(text),
  });
}
