import { createPrivacyClient } from '../../src/app/domain/privacy/api/privacy-client';
import type { ControllerMessage } from '../../src/app/domain/automation/runtime/controller.type';
import type { ChatContext } from '../../src/core/integrations/chatgpt/type';

declare const before: ChatContext;
declare const current: ChatContext;
declare const message: ControllerMessage;

export async function checkCompositionPorts() {
  const client = createPrivacyClient(chrome.runtime, () => {});
  const allowed: boolean = await client.check();
  const revision: number | null = client.revision();
  const same: boolean = sameTurn(before, current);
  const reason = continuationStopReason('response', DEFAULTS, 1);
  const reply = await chrome.runtime.sendMessage(message);
  // @ts-expect-error Raw runtime replies have not been validated.
  const ok: boolean = reply.ok;
  // @ts-expect-error The revision is nullable before admission.
  const admitted: number = client.revision();
  // @ts-expect-error The content controller cannot declare arbitrary RPC commands.
  const unsupported: ControllerMessage = { type: 'UNSUPPORTED' };
  // @ts-expect-error A lease release requires the owned token.
  const release: ControllerMessage = { type: 'LOCK_RELEASE' };
  return { allowed, revision, same, reason, ok, admitted, unsupported, release };
}
