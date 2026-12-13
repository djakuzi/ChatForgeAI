'use strict';

// The caller owns the permission scope and the user gesture.
/**
 * @param {import('./type').PermissionsTool} adapter
 * @returns {import('./type').PermissionsTool}
 */
function createPermissionsTool(adapter) {
  return Object.freeze({
    contains: (permissions) => adapter.contains(permissions),
    request: (permissions) => adapter.request(permissions),
    onAdded: (listener) => adapter.onAdded(listener),
    onRemoved: (listener) => adapter.onRemoved(listener),
  });
}
