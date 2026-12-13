'use strict';

// The calling scenario must establish admission and the target tab first.
/**
 * @param {import('./type').ChatScriptingPlatform} api
 * @param {number} tabId
 */
function injectChatContent(api, tabId) {
  return ToolScripting.create(api).executeScript({
    target: { tabId },
    files: ['settings.js', 'content.js'],
  });
}
