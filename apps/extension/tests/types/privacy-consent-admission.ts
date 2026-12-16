import { createPrivacyConsentRepository } from '../../src/app/domain/privacy/repository/privacy-consent';
import { createPrivacyAdmission } from '../../src/app/domain/privacy/runtime/privacy-admission';
import type {
  PrivacyAdmissionSource,
  PrivacyConsentOptions,
} from '../../src/app/domain/privacy/type';

export async function checkPrivacyConsent(
  options: PrivacyConsentOptions,
  source: PrivacyAdmissionSource,
) {
  const repository = createPrivacyConsentRepository(options);
  const admission = createPrivacyAdmission(source);
  const state = await repository.get();
  // @ts-expect-error Corrupted consent may have no revision.
  const revision: number = state.revision;
  // @ts-expect-error Consent decisions are a closed union.
  await repository.decide({ decision: 'pending', version: '1', expectedRevision: 0 });
  // @ts-expect-error Consent revision is numeric.
  await repository.authorize('1');
  // @ts-expect-error Admission may fail closed with null.
  const captured: number = await admission.capture();
  // @ts-expect-error Admission cannot accept a string revision.
  await admission.authorize('1');
  return { revision, captured };
}
