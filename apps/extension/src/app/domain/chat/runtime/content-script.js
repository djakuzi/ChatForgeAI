'use strict';

// The calling scenario must establish admission and the target tab first.
function injectChatContent(api, tabId) {
  return ToolScripting.create(api).executeScript({
    target: { tabId },
    files: ['settings.js', 'content.js'],
  });
}
