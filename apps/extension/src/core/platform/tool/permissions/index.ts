import type { PermissionsFactory, PermissionsPlatform, PermissionsTool } from './type';

export function createChromePermissionsAdapter(api: PermissionsPlatform): PermissionsTool {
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
    contains: (permissions) => api.permissions.contains(permissions),
    request: (permissions) => api.permissions.request(permissions),
    onAdded: (listener) => subscribe(api.permissions.onAdded, listener),
    onRemoved: (listener) => subscribe(api.permissions.onRemoved, listener),
  };
}

// Preserve synchronous request initiation and the caller's permission scope.
export function createPermissionsTool(adapter: PermissionsTool): PermissionsTool {
  return Object.freeze<PermissionsTool>({
    contains: (permissions) => adapter.contains(permissions),
    request: (permissions) => adapter.request(permissions),
    onAdded: (listener) => adapter.onAdded(listener),
    onRemoved: (listener) => adapter.onRemoved(listener),
  });
}

export const ToolPermissions: PermissionsFactory = Object.freeze<PermissionsFactory>({
  create: (api) => createPermissionsTool(createChromePermissionsAdapter(api)),
});

export type {
  PermissionScope,
  PermissionsTool,
  PermissionsPlatform,
  PermissionsFactory,
} from './type';
