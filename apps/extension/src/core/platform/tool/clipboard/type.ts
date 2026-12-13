export type ClipboardTool = Readonly<{
  writeText: (text: string) => Promise<void>;
}>;
