import type {
  PrivacyConsentOptions,
  PrivacyConsentRecord,
  PrivacyConsentRepository,
  PrivacyConsentState,
  PrivacyDecisionRequest,
} from '../type';

// Trusted bootstrap metadata only. Never store user content in the consent record.
// Mutation lock order: settings migration -> vault storage. authorize() is read-only.
export function createPrivacyConsentRepository({
  storage,
  policy,
  lockApi = navigator.locks,
  now = Date.now,
}: PrivacyConsentOptions): PrivacyConsentRepository {
  const key = 'privacyConsent';
  const policyVersion = policy?.version;
  const active = policy?.active === true;
  const decisions = ['accepted', 'declined', 'revoked'];
  if (typeof policyVersion !== 'string' || !policyVersion.trim() || policyVersion.length > 64)
    throw Error('Invalid privacy policy version');

  function valid(input: unknown): input is PrivacyConsentRecord {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
    const record = input as Record<string, unknown>;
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
  async function get(): Promise<PrivacyConsentState> {
    const record = (await storage.get(key))[key];
    const base = { policyVersion, active };
    if (record === undefined) return { ...base, status: 'required', revision: 0 };
    if (!valid(record)) return { ...base, status: 'invalid', revision: null };
    const status = record.policyVersion === policyVersion ? record.decision : 'required';
    return { ...base, status, revision: record.revision };
  }
  async function authorize(expectedRevision?: number) {
    const state = await get();
    return (
      state.active &&
      state.status === 'accepted' &&
      (expectedRevision === undefined || state.revision === expectedRevision)
    );
  }
  function decide({ decision, version, expectedRevision }: PrivacyDecisionRequest) {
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
        const fields = Object.keys(record) as (keyof PrivacyConsentRecord)[];
        if (!valid(saved) || fields.some((field) => saved[field] !== record[field]))
          throw Error('Consent write verification failed');
        return get();
      }),
    );
  }
  return Object.freeze({ get, authorize, decide });
}
