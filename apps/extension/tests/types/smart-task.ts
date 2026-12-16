import {
  createSmartStatusReader,
  parseSmartTaskStatus,
  smartTaskContinuationPrompt,
  smartTaskDecision,
  smartTaskInitialState,
} from '../../src/app/domain/automation/smart/index';
import type { SmartDecision, SmartStatus } from '../../src/app/domain/automation/smart/index';

export function checkSmartTask(turn: HTMLElement, response: string) {
  const marker = parseSmartTaskStatus(response);
  const reader = createSmartStatusReader(() => true);
  const status: SmartStatus = reader(turn, response, {});
  const prompt = smartTaskContinuationPrompt(status);
  const decision: SmartDecision = smartTaskDecision(status, smartTaskInitialState(), {
    now: 0,
    iterations: 0,
    maxIterations: 1,
  });
  // @ts-expect-error Raw response text is not a validated Smart Task status.
  smartTaskDecision(response, smartTaskInitialState(), { now: 0, iterations: 0, maxIterations: 1 });
  // @ts-expect-error A continuation prompt may be absent.
  const requiredPrompt: string = prompt;
  return { marker, status, decision, requiredPrompt };
}
