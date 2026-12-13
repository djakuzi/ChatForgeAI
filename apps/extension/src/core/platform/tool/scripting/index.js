'use strict';

/** @type {import('./type').ScriptingFactory} */
const ToolScripting = Object.freeze({
  create: (api) => createScriptingTool(createChromeScriptingAdapter(api)),
});
