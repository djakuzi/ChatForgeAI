'use strict';

/** @type {import('./type').PermissionsFactory} */
const ToolPermissions = Object.freeze({
  create: (api) => createPermissionsTool(createChromePermissionsAdapter(api)),
});
