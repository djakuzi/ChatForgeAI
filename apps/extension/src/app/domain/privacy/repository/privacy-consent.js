'use strict';

// Trusted bootstrap metadata only. Never store user content in the consent record.
// Mutation lock order: settings migration -> vault storage. authorize() is read-only.
/**
 * @param {import('../type').PrivacyConsentOptions} options
 * @returns {import('../type').PrivacyConsentRepository}
 */
function createPrivacyConsentRepository({
  storage,
  policy,
  lockApi = navigator.locks,
  now = Date.now,
}) {
  const key = 'privacyConsent';
  const policyVersion = policy?.version;
  const active = policy?.active === true;
  const decisions = ['accepted', 'declined', 'revoked'];
  if (typeof policyVersion !== 'string' || !policyVersion.trim() || policyVersion.length > 64)
    throw Error('Invalid privacy policy version');

  /**
   * @param {unknown} input
   * @returns {input is import('../type').PrivacyConsentRecord}
   */
  function valid(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
    const record = /** @type {Record<string, unknown>} */ (input);
    return (
      Object.keys(record).length === 4 &&
      typeof record.policyVersion === 'string' &&
      record.policyVersion.length > 0 &&
      record.policyVersion.length <= 64 &&
      typeof record.decision === 'string' &&
      decisions.includes(record.decision) &&
      typeof record.revision === 'number' &&
      Number.isSafeInteger(record.revision) &&
      record.revision > 0 &&
      typeof record.decidedAt === 'number' &&
      Number.isSafeInteger(record.decidedAt) &&
      record.decidedAt >= 0
    );
  }
  /** @returns {Promise<import('../type').PrivacyConsentState>} */
  async function get() {
    const record = (await storage.get(key))[key];
    const base = { policyVersion, active };
    if (record === undefined) return { ...base, status: 'required', revision: 0 };
    if (!valid(record)) return { ...base, status: 'invalid', revision: null };
    const status = record.policyVersion === policyVersion ? record.decision : 'required';
    return { ...base, status, revision: record.revision };
  }
  /** @param {number} [expectedRevision] */
  async function authorize(expectedRevision) {
    const state = await get();
    return (
      state.active &&
      state.status === 'accepted' &&
      (expectedRevision === undefined || state.revision === expectedRevision)
    );
  }
  /** @param {import('../type').PrivacyDecisionRequest} request */
  function decide({ decision, version, expectedRevision }) {
    return lockApi.request('auto-continue-settings-migration', () =>
      lockApi.request('auto-continue-vault-storage', async () => {
        const state = await get();
        if (!decisions.includes(decision) || version !== policyVersion)
          throw Error('Invalid or outdated consent decision');
        if (decision === 'accepted' && !active) throw Error('Privacy policy is not active');
        if (state.revision === null) throw Error('Invalid stored consent');
        if (state.revision !== expectedRevision) throw Error('Consent revision conflict');
        if (state.status === decision) return state;
        if (state.revision >= Number.MAX_SAFE_INTEGER) throw Error('Consent revision exhausted');
        const decidedAt = now();
        if (!Number.isSafeInteger(decidedAt) || decidedAt < 0) throw Error('Invalid consent time');
        const record = { policyVersion, decision, revision: state.revision + 1, decidedAt };
        await storage.set({ [key]: record });
        const saved = (await storage.get(key))[key];
        const fields = /** @type {(keyof import('../type').PrivacyConsentRecord)[]} */ (
          Object.keys(record)
        );
        if (!valid(saved) || fields.some((field) => saved[field] !== record[field]))
          throw Error('Consent write verification failed');
        return get();
      }),
    );
  }
  return Object.freeze({ get, authorize, decide });
}
