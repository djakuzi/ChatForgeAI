import { createSmartContinuationService } from '../../src/app/domain/automation/runtime/smart-continuation';
import type {
  SmartCheckpoint,
  SmartContinuationOptions,
  SmartDecision,
  SmartSettings,
} from '../../src/app/domain/automation/runtime/type';

declare const options: SmartContinuationOptions;
declare const input: unknown;
declare const turn: HTMLElement;

export function checkSmartPolicy(settings: SmartSettings) {
  const state = smartTaskInitialState();
  const status = parseSmartTaskStatus(input, settings);
  const decide = smartTaskDecision(status, state, { now: 100, iterations: 0, maxIterations: 5 });
  const reader = createSmartStatusReader(() => true);
  const observed = reader(turn, 'TASK_CONTINUE', settings);
  const prompt = smartTaskContinuationPrompt(observed, settings);
  createSmartContinuationService(options);
  let checkpoint: SmartCheckpoint | null = null;
  if (validSmartCheckpoint(input)) checkpoint = input;
  // @ts-expect-error Unknown strings are not validated marker identifiers.
  smartMarker('UNKNOWN', settings);
  // @ts-expect-error Unrecognized status must not enter the decision engine.
  smartTaskDecision('UNKNOWN', state, { now: 100, iterations: 0, maxIterations: 5 });
  // @ts-expect-error Continuation may return no prompt.
  const message: string = prompt;
  // @ts-expect-error A stop decision cannot use the waiting reason.
  const invalid: SmartDecision = { action: 'stop', reason: 'waiting', delay: 0, nextState: state };
  // @ts-expect-error Unknown input must pass checkpoint validation first.
  const unchecked = input.turnKey;
  return { decide, checkpoint, message, invalid, unchecked };
}
