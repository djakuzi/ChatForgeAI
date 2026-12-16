// Public module API. Composition remains the responsibility of the trusted worker.
export { createVaultCrypto } from './vault-crypto';
export { createVaultKeyRepository } from './vault-keys';
export { createSecureStorage } from './secure-storage';
export type {
  SecureStorage,
  VaultBatchChange,
  VaultBatchOptions,
  VaultCrypto,
  VaultInitialization,
  VaultKeyRepository,
  VaultLockApi,
} from './type';
