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

type PermissionEvent = {
  addListener: (listener: (scope: PermissionScope) => void) => void;
  removeListener: (listener: (scope: PermissionScope) => void) => void;
};

export type PermissionsPlatform = {
  permissions: Pick<PermissionsTool, 'contains' | 'request'> & {
    onAdded: PermissionEvent;
    onRemoved: PermissionEvent;
  };
};

export type PermissionsFactory = Readonly<{
  create: (api: PermissionsPlatform) => PermissionsTool;
}>;
