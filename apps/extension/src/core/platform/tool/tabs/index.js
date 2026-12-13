'use strict';

const ToolTabs = Object.freeze({
  create: (api) => createTabsTool(createChromeTabsAdapter(api)),
});
