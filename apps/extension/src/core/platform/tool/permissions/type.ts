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
