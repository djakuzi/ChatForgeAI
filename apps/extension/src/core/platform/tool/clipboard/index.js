'use strict';

/** @type {import('./type').ClipboardFactory} */
const ToolClipboard = Object.freeze({
  create: (api) => createClipboardTool(createWebClipboardAdapter(api)),
});
