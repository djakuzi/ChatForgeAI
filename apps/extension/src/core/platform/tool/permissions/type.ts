import type { EventPort } from '../../event';

export type PermissionScope = {
  origins?: string[];
  permissions?: string[];
};

export type PermissionsTool = Readonly<{
  contains: (scope: PermissionScope) => Promise<boolean>;
  request: (scope: PermissionScope) => Promise<boolean>;
  onAdded: (listener: (scope: PermissionScope) => void) => () => void;
  onRemoved: (listener: (scope: PermissionScope) => void) => () => void;
}>;

export type PermissionsPlatform = {
  permissions: Pick<PermissionsTool, 'contains' | 'request'> & {
    onAdded: EventPort<[PermissionScope]>;
    onRemoved: EventPort<[PermissionScope]>;
  };
};

export type PermissionsFactory = Readonly<{
  create: (api: PermissionsPlatform) => PermissionsTool;
}>;
