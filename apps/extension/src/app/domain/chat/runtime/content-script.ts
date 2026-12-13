import { ToolScripting } from '../../../../core/platform/tool/scripting';
import type { ChatScriptingPlatform } from './type';

// The calling scenario must establish admission and the target tab first.
export function injectChatContent(api: ChatScriptingPlatform, tabId: number) {
  return ToolScripting.create(api).executeScript({
    target: { tabId },
    files: ['settings.js', 'content.js'],
  });
}
