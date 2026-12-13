'use strict';

// Called only by the trusted privacy lifecycle. Do not inject a controller to stop it.
// A missing acknowledgement on a known tab is not proof of cancellation.
globalThis.stopPrivacyRuntime = async () => {
  privacyRuntimeStopping = true;
  privacyStopConfirmed = false;
  globalThis.orchestratorAccess.stop();
  const known = new Set(await globalThis.drainPrivacyManager());
  for (const lease of Object.values(await serialized(locks))) known.add(lease.tabId);
  const discovered = await leaseTabs.query({ url: 'https://chatgpt.com/*' });
  const targets = new Set([...known, ...discovered.map((tab) => tab.id)].filter(Number.isInteger));
  const results = await Promise.all(
    [...targets].map(async (id) => {
      try {
        const response = await leaseMessaging.sendTab(id, { type: 'PRIVACY_STOP' }, { frameId: 0 });
        return response?.ok === true;
      } catch (error) {
        if (!known.has(id) && /Receiving end does not exist/i.test(error?.message || ''))
          return true;
        try {
          await leaseTabs.get(id);
        } catch (missing) {
          return /No tab with id|Invalid tab ID/i.test(missing?.message || '');
        }
        return false;
      }
    }),
  );
  const orchestratorIdle = await navigator.locks.request(
    'auto-continue-orchestrator-run',
    { ifAvailable: true },
    (lock) => Boolean(lock),
  );
  // Owners release their own leases; the coordinator never deletes uncertain records or leases.
  const remaining = await serialized(locks);
  const workerIdle = globalThis.orchestratorAccess.stop();
  privacyStopConfirmed =
    results.every(Boolean) && orchestratorIdle && workerIdle && Object.keys(remaining).length === 0;
  return privacyStopConfirmed;
};

// Called only after the lifecycle has received a confirmed stop while admission is closed.
globalThis.resetPrivacyRuntime = async () => {
  if (
    !privacyRuntimeStopping ||
    !privacyStopConfirmed ||
    Object.keys(await serialized(locks)).length
  )
    return false;
  if ((await globalThis.resetPrivacyManager()) !== true) return false;
  if (!globalThis.orchestratorAccess.reset()) return false;
  privacyStopConfirmed = false;
  privacyRuntimeStopping = false;
  return true;
};
