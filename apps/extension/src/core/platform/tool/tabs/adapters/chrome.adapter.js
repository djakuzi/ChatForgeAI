'use strict';

function createChromeTabsAdapter(api) {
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
