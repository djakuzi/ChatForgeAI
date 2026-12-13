'use strict';

/**
 * @template TDetails, TResult
 * @param {import('../type').ScriptingPlatform<TDetails, TResult>} api
 * @returns {import('../type').ScriptingTool<TDetails, TResult>}
 */
function createChromeScriptingAdapter(api) {
  return {
    executeScript: (details) => api.scripting.executeScript(details),
  };
}
