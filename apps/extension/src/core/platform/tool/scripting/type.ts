// The caller owns admission and the script selection; the adapter owns native types.
export type ScriptingTool<TDetails, TResult> = Readonly<{
  executeScript: (details: TDetails) => Promise<TResult>;
}>;
