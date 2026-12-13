'use strict';

/** @type {import('./type').TabsFactory} */
const ToolTabs = Object.freeze({
  create: (api) => createTabsTool(createChromeTabsAdapter(api)),
});
