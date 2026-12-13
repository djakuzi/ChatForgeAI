'use strict';
// Serialize leases even if the worker is suspended between requests.
const leasePlatform = /** @type {import('./lease.type').LeasePlatform} */ (
  /** @type {unknown} */ (chrome)
);
const serialized = ToolLocking.createSerialExecutor();
const leaseStorage = ToolStorage.createSessionRecord('locks');
const leaseMessaging = ToolMessaging.create(leasePlatform);
const leaseTabs = ToolTabs.create(leasePlatform);
/** @returns {Promise<import('./lease.type').LeaseTable>} */
async function locks() {
  // Retain legacy session records, including leases with no privacy revision.
  // This compatibility assertion is not validation of each stored lease.
  const stored = /** @type {import('./lease.type').LeaseTable | null | undefined} */ (
    await leaseStorage.read()
  );
  return stored || {};
}
/**
 * @param {number} tabId
 * @param {string} token
 */
async function isAlive(tabId, token) {
  try {
    const r = await leaseMessaging.sendTab(tabId, { type: 'LEASE_PING', token });
    const reply = /** @type {{alive?: unknown} | null | undefined} */ (r);
    return reply?.alive !== false;
  } catch (error) {
    // A missing receiver means the previous content script no longer exists.
    const failure = /** @type {{message?: unknown} | null | undefined} */ (error);
    if (/Receiving end does not exist/i.test(String(failure?.message || ''))) return false;
    try {
      await leaseTabs.get(tabId);
      return true;
    } catch {
      return false;
    }
  }
}
