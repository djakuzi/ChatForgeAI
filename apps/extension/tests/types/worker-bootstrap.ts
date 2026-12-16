import type { JournalHost } from '../../src/app/domain/automation/smart/journal-rpc.type';
import type { PrivacyShutdownHost } from '../../src/app/domain/privacy/runtime/shutdown.type';
import type { LeaseHost } from '../../src/app/domain/sessions/runtime/lease.type';
import type { ManagerHost } from '../../src/app/domain/sessions/runtime/manager.type';
import type { WorkerHost } from '../../src/app/setup/worker/type';

export async function checkWorkerHost(
  host: WorkerHost,
  lifecycle: Pick<ManagerHost, 'drainPrivacyManager' | 'resetPrivacyManager'>,
) {
  const journal: JournalHost = host;
  const lease: LeaseHost = host;
  const manager: ManagerHost = { ...host, ...lifecycle };
  const shutdown: PrivacyShutdownHost = { ...host, ...lifecycle };
  // @ts-expect-error Worker admission cannot accept a string revision.
  await host.privacyAdmission.authorize('1');
  // @ts-expect-error Settings writes require a revision and CAS candidate.
  await host.globalSettingsAccess.set(1);
  // @ts-expect-error Shutdown cannot be reset with a supplied consent revision.
  await host.resetPrivacyRuntime(1);
  // @ts-expect-error Journal storage cannot omit its CAS revision.
  await host.smartJournalStorage.set(1, {});
  // @ts-expect-error The worker host does not expose raw Vault keys.
  host.keys;
  return { journal, lease, manager, shutdown };
}
