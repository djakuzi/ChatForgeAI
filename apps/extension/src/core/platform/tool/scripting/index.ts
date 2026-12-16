import type { ScriptingFactory, ScriptingPlatform, ScriptingTool } from './type';

export function createChromeScriptingAdapter<TDetails, TResult>(
  api: ScriptingPlatform<TDetails, TResult>,
): ScriptingTool<TDetails, TResult> {
  return {
    executeScript: (details) => api.scripting.executeScript(details),
  };
}

// Authorization, script selection and retry decisions belong to the caller.
export function createScriptingTool<TDetails, TResult>(
  adapter: ScriptingTool<TDetails, TResult>,
): ScriptingTool<TDetails, TResult> {
  return Object.freeze<ScriptingTool<TDetails, TResult>>({
    executeScript: (details) => adapter.executeScript(details),
  });
}

export const ToolScripting: ScriptingFactory = Object.freeze<ScriptingFactory>({
  create: (api) => createScriptingTool(createChromeScriptingAdapter(api)),
});

export type { ScriptingTool, ScriptingPlatform, ScriptingFactory } from './type';
