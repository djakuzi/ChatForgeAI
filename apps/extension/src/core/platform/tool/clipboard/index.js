'use strict';

const ToolClipboard = Object.freeze({
  create: (api) => createClipboardTool(createWebClipboardAdapter(api)),
});
