// Test-only adapter for the cross-context Vault browser regression.
import {
  createSecureStorage,
  createVaultCrypto,
  createVaultKeyRepository,
} from '../../src/core/platform/storage/vault';
import { createPrivacyConsentRepository } from '../../src/app/domain/privacy/repository/privacy-consent';
import { createPrivacyLifecycle } from '../../src/app/domain/privacy/runtime/privacy-lifecycle';

Object.assign(globalThis, {
  createSecureStorage,
  createVaultCrypto,
  createVaultKeyRepository,
  createPrivacyConsentRepository,
  createPrivacyLifecycle,
});
