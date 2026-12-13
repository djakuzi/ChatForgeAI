'use strict';

function createChromeScriptingAdapter(api) {
  return {
    executeScript: (details) => api.scripting.executeScript(details),
  };
}
