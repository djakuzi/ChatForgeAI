export type ClipboardTool = Readonly<{
  writeText: (text: string) => Promise<void>;
}>;

export type ClipboardPlatform = { clipboard: ClipboardTool };

export type ClipboardFactory = Readonly<{
  create: (api: ClipboardPlatform) => ClipboardTool;
}>;
