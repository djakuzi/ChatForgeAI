'use strict';

// Tab transport only: route checks and permission decisions belong to callers.
/**
 * @template TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged
 * @param {import('./type').TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>} adapter
 * @returns {import('./type').TabsTool<TTab, TQuery, TCreate, TUpdate, TRemoved, TChanged>}
 */
function createTabsTool(adapter) {
  return Object.freeze({
    get: (id) => adapter.get(id),
    query: (query) => adapter.query(query),
    create: (properties) => adapter.create(properties),
    update: (id, properties) => adapter.update(id, properties),
    onCreated: (listener) => adapter.onCreated(listener),
    onRemoved: (listener) => adapter.onRemoved(listener),
    onUpdated: (listener) => adapter.onUpdated(listener),
  });
}
