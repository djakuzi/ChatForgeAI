'use strict';

// The caller owns consent, permission checks, serialization and retry decisions.
/**
 * @param {import('./type').ChatRuntimeOptions} options
 * @returns {import('./type').ChatRuntime}
 */
function createChatRuntimeService({ tabTool, messaging, inject }) {
  async function listTabs() {
    const list = await tabTool.query({ url: 'https://chatgpt.com/*' });
    return list
      .map((tab) => ({
        id: tab.id,
        route: chatRoute(tab.url),
        title: (tab.title || 'ChatGPT').slice(0, 160),
      }))
      .filter(
        /** @returns {tab is import('./type').ManagedChatTab} */
        (tab) => typeof tab.id === 'number' && Number.isInteger(tab.id) && Boolean(tab.route),
      );
  }
  /**
   * @param {number} id
   * @param {string} route
   */
  async function requireRoute(id, route) {
    const tab = await tabTool.get(id);
    if (chatRoute(tab.url) !== route) throw Error('Вкладка закрыта или чат изменился.');
    return tab;
  }
  /**
   * @param {number} id
   * @param {import('./type').ChatCommandArgs} args
   */
  async function send(id, ...[type, extra]) {
    return messaging.sendTab(id, { type, ...extra });
  }
  /** @param {number} id */
  async function connect(id) {
    await inject(id);
  }

  return Object.freeze({ listTabs, requireRoute, send, connect });
}
