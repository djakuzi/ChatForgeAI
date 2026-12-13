import { createOrchestratorBridgeService } from '../../src/app/domain/automation/runtime/orchestrator-bridge';
import { createControllerCommands } from '../../src/app/domain/automation/runtime/controller-commands';
import type {
  ControllerCommand,
  ControllerCommandsOptions,
} from '../../src/app/domain/automation/runtime/controller-commands.type';
import type {
  OrchestratorBridgeOptions,
  OrchestratorPort,
  OrchestratorTurnResult,
} from '../../src/app/domain/automation/runtime/orchestrator-bridge.type';

declare const bridgeOptions: OrchestratorBridgeOptions;
declare const commandOptions: ControllerCommandsOptions;
declare const port: OrchestratorPort;
declare const input: unknown;

export async function checkControllerCommands() {
  const bridge = createOrchestratorBridgeService(bridgeOptions);
  bridge.connectOrchestrator(port);
  const draft = await bridge.prepareDraft({ prompt: 'next', expectedRoute: '/c/chat' });
  const commands = createControllerCommands({
    ...commandOptions,
    prepareDraft: bridge.prepareDraft,
  });
  const message: ControllerCommand = {
    type: 'SMART_RESTORE',
    expectedRoute: '/c/chat',
    expectedAttemptId: 'attempt',
  };
  commands.receive(message, { id: 'extension' }, () => {});
  commands.receive(input, {}, () => {});
  // @ts-expect-error Restore requires an attempt identifier.
  const restore: ControllerCommand = { type: 'SMART_RESTORE', expectedRoute: '/c/chat' };
  const reviewCandidate = {
    type: 'SMART_REVIEW_ATTEMPT' as const,
    expectedRoute: '/c/chat',
    expectedAttemptId: 'attempt',
    acknowledged: false,
  };
  // @ts-expect-error Review requires explicit acknowledgement.
  const review: ControllerCommand = reviewCandidate;
  // @ts-expect-error A successful turn must have response text.
  const result: OrchestratorTurnResult = { ok: true };
  // @ts-expect-error The bridge cannot release a nullable lease.
  bridgeOptions.releaseLease(null);
  // @ts-expect-error Unknown input has no validated command discriminator.
  const type = input.type;
  return { draft, restore, review, result, type };
}
