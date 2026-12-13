// Narrow structural ports for the legacy worker storage default and content
// composition. These are not declarations of the complete Chrome API.
declare const chrome: {
  runtime: import('../../src/app/domain/automation/runtime/controller.type').ControllerRuntime;
  storage: {
    session: import('../../src/core/platform/tool/storage/type').SessionStorageArea;
  } & import('../../src/app/domain/automation/runtime/controller.type').ContentStorageEvents;
};
