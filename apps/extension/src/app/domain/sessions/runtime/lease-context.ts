import { ToolLocking } from '../../../../core/platform/tool/locking';
import { ToolMessaging } from '../../../../core/platform/tool/messaging';
import { ToolStorage } from '../../../../core/platform/tool/storage';
import { ToolTabs } from '../../../../core/platform/tool/tabs';
import type { LeasePlatform, LeaseTable } from './lease.type';

declare const chrome: LeasePlatform;

// Serialize leases even if the worker is suspended between requests.
export const leasePlatform = chrome;
export const serialized = ToolLocking.createSerialExecutor();
export const leaseStorage = ToolStorage.createSessionRecord('locks');
export const leaseMessaging = ToolMessaging.create(leasePlatform);
export const leaseTabs = ToolTabs.create(leasePlatform);
export async function locks(): Promise<LeaseTable> {
  // Retain legacy session records, including leases with no privacy revision.
  // This compatibility assertion is not validation of each stored lease.
  const stored = (await leaseStorage.read()) as LeaseTable | null | undefined;
  return stored || {};
}
export async function isAlive(tabId: number, token: string) {
  try {
    const r = await leaseMessaging.sendTab(tabId, { type: 'LEASE_PING', token });
    const reply = r as { alive?: unknown } | null | undefined;
    return reply?.alive !== false;
  } catch (error) {
    // A missing receiver means the previous content script no longer exists.
    const failure = error as { message?: unknown } | null | undefined;
    if (/Receiving end does not exist/i.test(String(failure?.message || ''))) return false;
    try {
      await leaseTabs.get(tabId);
      return true;
    } catch {
      return false;
    }
  }
}
