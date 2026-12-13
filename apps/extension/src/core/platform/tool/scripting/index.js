'use strict';

const ToolScripting = Object.freeze({
  create: (api) => createScriptingTool(createChromeScriptingAdapter(api)),
});
