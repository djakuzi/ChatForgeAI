'use strict';

// The caller owns authorization, script selection and retry decisions.
function createScriptingTool(adapter) {
  return Object.freeze({
    executeScript: (details) => adapter.executeScript(details),
  });
}
