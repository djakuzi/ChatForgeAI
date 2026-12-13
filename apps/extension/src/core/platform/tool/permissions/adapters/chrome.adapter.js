'use strict';

function createChromePermissionsAdapter(api) {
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
