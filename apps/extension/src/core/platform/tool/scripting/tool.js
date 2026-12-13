'use strict';

// The caller owns authorization, script selection and retry decisions.
/**
 * @template TDetails, TResult
 * @param {import('./type').ScriptingTool<TDetails, TResult>} adapter
 * @returns {import('./type').ScriptingTool<TDetails, TResult>}
 */
function createScriptingTool(adapter) {
  return Object.freeze({
    executeScript: (details) => adapter.executeScript(details),
  });
}
