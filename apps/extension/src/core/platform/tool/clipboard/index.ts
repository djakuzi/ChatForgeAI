import type { ClipboardFactory, ClipboardPlatform, ClipboardTool } from './type';

export function createWebClipboardAdapter(api: ClipboardPlatform): ClipboardTool {
  return {
    writeText: (text) => api.clipboard.writeText(text),
  };
}

// The caller owns consent, user activation, text selection and error presentation.
export function createClipboardTool(adapter: ClipboardTool): ClipboardTool {
  return Object.freeze<ClipboardTool>({
    writeText: (text) => adapter.writeText(text),
  });
}

export const ToolClipboard: ClipboardFactory = Object.freeze<ClipboardFactory>({
  create: (api) => createClipboardTool(createWebClipboardAdapter(api)),
});

export type { ClipboardTool, ClipboardPlatform, ClipboardFactory } from './type';
