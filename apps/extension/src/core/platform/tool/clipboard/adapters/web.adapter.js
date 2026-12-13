'use strict';

function createWebClipboardAdapter(api) {
  return {
    writeText: (text) => api.clipboard.writeText(text),
  };
}
