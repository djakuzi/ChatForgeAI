'use strict';

/**
 * @param {import('../type').ClipboardPlatform} api
 * @returns {import('../type').ClipboardTool}
 */
function createWebClipboardAdapter(api) {
  return {
    writeText: (text) => api.clipboard.writeText(text),
  };
}
