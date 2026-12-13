'use strict';
// Serialize leases even if the worker is suspended between requests.
const serialized = ToolLocking.createSerialExecutor();
const leaseStorage = ToolStorage.createSessionRecord('locks');
const leaseMessaging = ToolMessaging.create(chrome);
const leaseTabs = ToolTabs.create(chrome);
async function locks() {
  return (await leaseStorage.read()) || {};
}
async function isAlive(tabId, token) {
  try {
    const r = await leaseMessaging.sendTab(tabId, { type: 'LEASE_PING', token });
    return r?.alive !== false;
  } catch (error) {
    // A missing receiver means the previous content script no longer exists.
    if (/Receiving end does not exist/i.test(error?.message || '')) return false;
    try {
      await leaseTabs.get(tabId);
      return true;
    } catch {
      return false;
    }
  }
}
