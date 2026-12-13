import { registerPrivacyConsentMessages } from '../../src/app/domain/privacy/api/privacy-bridge';
import { createPrivacyLifecycle } from '../../src/app/domain/privacy/runtime/privacy-lifecycle';
import type {
  PrivacyConsentRuntime,
  PrivacyLifecycleOptions,
  PrivacyStopMarker,
} from '../../src/app/domain/privacy/type';

export async function checkPrivacyLifecycle(
  options: PrivacyLifecycleOptions,
  runtime: PrivacyConsentRuntime,
) {
  const lifecycle = createPrivacyLifecycle(options);
  registerPrivacyConsentMessages(runtime, lifecycle, 'https://example.invalid/privacy');
  const state = await lifecycle.recover();
  const pending: boolean = state.stopPending;
  // @ts-expect-error Acceptance is not a pending stop decision.
  const marker: PrivacyStopMarker = { decision: 'accepted', version: '1', expectedRevision: 0 };
  // @ts-expect-error Recovery requires a numeric revision.
  await lifecycle.recover({ version: '1', expectedRevision: '1' });
  // @ts-expect-error Consent decision requires a policy version.
  await lifecycle.decide({ decision: 'revoked', expectedRevision: 1 });
  // @ts-expect-error Bridge requires the recovery port.
  registerPrivacyConsentMessages(runtime, options.repository, 'https://example.invalid/privacy');
  // @ts-expect-error Quiesce must confirm with a boolean.
  createPrivacyLifecycle({ ...options, quiesce: async () => 'true' });
  return { pending, marker };
}
