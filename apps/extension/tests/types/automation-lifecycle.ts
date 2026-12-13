import {
  createAutomationRunState,
  createRunLifecycleService,
} from '../../src/app/domain/automation/runtime/run-lifecycle';
import { createGenerationLifecycleService } from '../../src/app/domain/automation/runtime/generation-lifecycle';
import type {
  AutomationSettings,
  GenerationLifecycleOptions,
  RunLifecycleOptions,
  SmartState,
} from '../../src/app/domain/automation/runtime/type';
import type { ChatContext } from '../../src/core/integrations/chatgpt/type';

declare const defaults: AutomationSettings;
declare const initial: () => SmartState;
declare const ctx: ChatContext;
declare const runOptions: RunLifecycleOptions<{ mode: string }>;
declare const generationOptions: GenerationLifecycleOptions;

export async function checkLifecycle() {
  const run = createAutomationRunState(defaults, initial);
  const lifecycle = createRunLifecycleService({ ...runOptions, run });
  const result: { mode: string } = await lifecycle.begin({ automationMode: 'smart' });
  lifecycle.pause();
  lifecycle.resume();
  lifecycle.stop('done', 'completed');
  const generation = createGenerationLifecycleService(generationOptions);
  generation.queueCompleted(ctx, 100);
  const pending = generation.takePending();
  generation.setPending(pending);
  generation.setManual({ path: '/c/chat', key: null, expires: 200 });
  // @ts-expect-error The run cannot enter an arbitrary mode.
  run.mode = 'finished';
  // @ts-expect-error Only defined stop codes are accepted.
  lifecycle.stop('done', 'finished');
  // @ts-expect-error A raw context has no pending text or expiration.
  generation.setPending(ctx);
  // @ts-expect-error Generation evidence is nullable.
  const key: string = generation.generation().key;
  const reply = await runOptions.smartJournal('SMART_ATTEMPT_CHECK', 'token', ctx, null, {
    discardCheckpoint: true,
  });
  // @ts-expect-error Journal checkpoints must pass validation before access.
  const turn = reply?.checkpoint.turnKey;
  return { result, key, turn };
}
