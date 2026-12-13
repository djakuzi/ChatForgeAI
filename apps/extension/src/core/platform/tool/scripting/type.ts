// The caller owns admission and the script selection; the adapter owns native types.
export type ScriptingTool<TDetails, TResult> = Readonly<{
  executeScript: (details: TDetails) => Promise<TResult>;
}>;

export type ScriptingPlatform<TDetails, TResult> = {
  scripting: ScriptingTool<TDetails, TResult>;
};

export type ScriptingFactory = Readonly<{
  create: <TDetails, TResult>(
    api: ScriptingPlatform<TDetails, TResult>,
  ) => ScriptingTool<TDetails, TResult>;
}>;
