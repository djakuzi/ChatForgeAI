'use strict';

/**
 * @template TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged
 * @param {import('../type').TabsPlatform<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>} api
 * @returns {import('../type').TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>}
 */
function createChromeTabsAdapter(api) {
  /**
   * @template {unknown[]} TArgs
   * @param {{addListener: (listener: (...args: TArgs) => void) => void, removeListener: (listener: (...args: TArgs) => void) => void}} event
   * @param {(...args: TArgs) => void} listener
   */
  function subscribe(event, listener) {
    event.addListener(listener);
    return () => event.removeListener(listener);
  }

  return {
    get: (id) => api.tabs.get(id),
    query: (query) => api.tabs.query(query),
    create: (properties) => api.tabs.create(properties),
    update: (id, properties) => api.tabs.update(id, properties),
    onCreated: (listener) => subscribe(api.tabs.onCreated, listener),
    onRemoved: (listener) => subscribe(api.tabs.onRemoved, listener),
    onUpdated: (listener) => subscribe(api.tabs.onUpdated, listener),
  };
}
