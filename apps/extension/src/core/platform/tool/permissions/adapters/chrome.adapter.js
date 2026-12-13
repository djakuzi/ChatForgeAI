'use strict';

/**
 * @param {import('../type').PermissionsPlatform} api
 * @returns {import('../type').PermissionsTool}
 */
function createChromePermissionsAdapter(api) {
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
    contains: (permissions) => api.permissions.contains(permissions),
    request: (permissions) => api.permissions.request(permissions),
    onAdded: (listener) => subscribe(api.permissions.onAdded, listener),
    onRemoved: (listener) => subscribe(api.permissions.onRemoved, listener),
  };
}
