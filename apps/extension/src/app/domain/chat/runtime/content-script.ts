import { ToolScripting } from '../../../../core/platform/tool/scripting';
import type { ChatScriptingPlatform } from './type';

// Only the candidate module bundler defines this compile-time flag.
declare const __CHATFORGE_MODULE_BUILD__: boolean;

// The calling scenario must establish admission and the target tab first.
export function injectChatContent(api: ChatScriptingPlatform, tabId: number) {
  return ToolScripting.create(api).executeScript({
    target: { tabId },
    files:
      typeof __CHATFORGE_MODULE_BUILD__ !== 'undefined' && __CHATFORGE_MODULE_BUILD__
        ? ['content.js']
        : ['settings.js', 'content.js'],
  });
}
