import type { TabsFactory, TabsPlatform, TabsTool } from './type';

export function createChromeTabsAdapter<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>(
  api: TabsPlatform<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>,
): TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged> {
  function subscribe<TArgs extends unknown[]>(
    event: {
      addListener: (listener: (...args: TArgs) => void) => void;
      removeListener: (listener: (...args: TArgs) => void) => void;
    },
    listener: (...args: TArgs) => void,
  ) {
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

// Route checks and permission decisions remain with the caller.
export function createTabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>(
  adapter: TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>,
): TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged> {
  return Object.freeze<TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>>({
    get: (id) => adapter.get(id),
    query: (query) => adapter.query(query),
    create: (properties) => adapter.create(properties),
    update: (id, properties) => adapter.update(id, properties),
    onCreated: (listener) => adapter.onCreated(listener),
    onRemoved: (listener) => adapter.onRemoved(listener),
    onUpdated: (listener) => adapter.onUpdated(listener),
  });
}

export const ToolTabs: TabsFactory = Object.freeze<TabsFactory>({
  create: (api) => createTabsTool(createChromeTabsAdapter(api)),
});

export type { TabsTool, TabsPlatform, TabsFactory } from './type';
