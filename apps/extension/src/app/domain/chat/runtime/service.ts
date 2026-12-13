import { chatRoute } from '../../sessions/model';
import type { ChatCommandArgs, ChatRuntime, ChatRuntimeOptions, ManagedChatTab } from './type';

// The caller owns consent, permission checks, serialization and retry decisions.
export function createChatRuntimeService({
  tabTool,
  messaging,
  inject,
}: ChatRuntimeOptions): ChatRuntime {
  async function listTabs() {
    const list = await tabTool.query({ url: 'https://chatgpt.com/*' });
    return list
      .map((tab) => ({
        id: tab.id,
        route: chatRoute(tab.url),
        title: (tab.title || 'ChatGPT').slice(0, 160),
      }))
      .filter(
        (tab): tab is ManagedChatTab =>
          typeof tab.id === 'number' && Number.isInteger(tab.id) && Boolean(tab.route),
      );
  }
  async function requireRoute(id: number, route: string) {
    const tab = await tabTool.get(id);
    if (chatRoute(tab.url) !== route) throw Error('Вкладка закрыта или чат изменился.');
    return tab;
  }
  async function send(id: number, ...[type, extra]: ChatCommandArgs) {
    return messaging.sendTab(id, { type, ...extra });
  }
  async function connect(id: number) {
    await inject(id);
  }

  return Object.freeze({ listTabs, requireRoute, send, connect });
}
