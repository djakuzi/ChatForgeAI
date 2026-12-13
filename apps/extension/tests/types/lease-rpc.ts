import { isAlive, locks } from '../../src/app/domain/sessions/runtime/lease-context';
import type {
  Lease,
  LeaseCommand,
  LeaseTable,
} from '../../src/app/domain/sessions/runtime/lease.type';

export async function checkLeaseContracts() {
  const leases: LeaseTable = await locks();
  const lease: Lease = leases['chat:example'];
  const command: LeaseCommand = { type: 'LOCK_RELEASE', token: lease.token };
  const alive: boolean = await isAlive(lease.tabId, lease.token);
  // @ts-expect-error Lease acquisition requires a key.
  const acquire: LeaseCommand = { type: 'LOCK_ACQUIRE', token: 'run' };
  // @ts-expect-error Lease transport does not expose START.
  const start: LeaseCommand = { type: 'START', settings: {} };
  // @ts-expect-error Lease owners are numeric tab IDs.
  await isAlive('1', 'run');
  // @ts-expect-error Legacy leases may have no consent revision.
  const revision: number = lease.privacyRevision;
  // @ts-expect-error Lease records do not contain prompt settings.
  lease.settings;
  return { command, alive, acquire, start, revision };
}
