'use strict';

const ToolPermissions = Object.freeze({
  create: (api) => createPermissionsTool(createChromePermissionsAdapter(api)),
});
