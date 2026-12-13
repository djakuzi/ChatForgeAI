import { privacyStopAcknowledged } from '../../src/app/domain/privacy/runtime/shutdown';
import type { PrivacyShutdownHost } from '../../src/app/domain/privacy/runtime/shutdown.type';

export async function checkPrivacyShutdown(host: PrivacyShutdownHost) {
  const stopped: boolean = await host.stopPrivacyRuntime();
  const reset: boolean = await host.resetPrivacyRuntime();
  const known: number[] = await host.drainPrivacyManager();
  // @ts-expect-error Shutdown acknowledgement is not a promise of a tab ID.
  const id: number = await host.stopPrivacyRuntime();
  // @ts-expect-error Reset does not accept a replacement consent revision.
  await host.resetPrivacyRuntime(1);
  // @ts-expect-error Shutdown does not expose Orchestrator business operations.
  host.orchestratorAccess.execute(1, 'list', []);
  // @ts-expect-error Draining returns numeric tab IDs.
  const tabs: string[] = await host.drainPrivacyManager();
  // @ts-expect-error Stop acknowledgement is a boolean, not a string.
  const acknowledgement: string = privacyStopAcknowledged({ ok: true });
  return { stopped, reset, known, id, tabs, acknowledgement };
}
