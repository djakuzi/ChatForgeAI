'use strict';

const shutdownHost =
  /** @type {typeof globalThis & import('./shutdown.type').PrivacyShutdownHost} */ (globalThis);

/**
 * @param {unknown} response
 * @returns {boolean}
 */
function privacyStopAcknowledged(response) {
  return Boolean(
    response &&
    typeof response === 'object' &&
    !Array.isArray(response) &&
    /** @type {Record<string, unknown>} */ (response).ok === true,
  );
}

// Called only by the trusted privacy lifecycle. Do not inject a controller to stop it.
// A missing acknowledgement on a known tab is not proof of cancellation.
shutdownHost.stopPrivacyRuntime = async () => {
  privacyRuntimeStopping = true;
  privacyStopConfirmed = false;
  shutdownHost.orchestratorAccess.stop();
  const known = new Set(await shutdownHost.drainPrivacyManager());
  for (const lease of Object.values(await serialized(locks))) known.add(lease.tabId);
  const discovered = await leaseTabs.query({ url: 'https://chatgpt.com/*' });
  const targets = new Set(
    [...known, ...discovered.map((tab) => tab.id)].filter(
      /** @returns {id is number} */
      (id) => typeof id === 'number' && Number.isInteger(id),
    ),
  );
  const results = await Promise.all(
    [...targets].map(async (id) => {
      try {
        const response = await leaseMessaging.sendTab(id, { type: 'PRIVACY_STOP' }, { frameId: 0 });
        return privacyStopAcknowledged(response);
      } catch (error) {
        const failure = /** @type {{message?: unknown} | null | undefined} */ (error);
        if (!known.has(id) && /Receiving end does not exist/i.test(String(failure?.message || '')))
          return true;
        try {
          await leaseTabs.get(id);
        } catch (missing) {
          const failure = /** @type {{message?: unknown} | null | undefined} */ (missing);
          return /No tab with id|Invalid tab ID/i.test(String(failure?.message || ''));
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
  const workerIdle = shutdownHost.orchestratorAccess.stop();
  privacyStopConfirmed =
    results.every(Boolean) && orchestratorIdle && workerIdle && Object.keys(remaining).length === 0;
  return privacyStopConfirmed;
};

// Called only after the lifecycle has received a confirmed stop while admission is closed.
shutdownHost.resetPrivacyRuntime = async () => {
  if (
    !privacyRuntimeStopping ||
    !privacyStopConfirmed ||
    Object.keys(await serialized(locks)).length
  )
    return false;
  if ((await shutdownHost.resetPrivacyManager()) !== true) return false;
  if (!shutdownHost.orchestratorAccess.reset()) return false;
  privacyStopConfirmed = false;
  privacyRuntimeStopping = false;
  return true;
};
