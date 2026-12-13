import { createSecureStorage } from '../../src/core/platform/storage/vault/index';
import type { VaultKeyRepository } from '../../src/core/platform/storage/vault/type';

export async function checkSecureStorage(keys: VaultKeyRepository) {
  const storage = createSecureStorage(keys, async () => true);
  await storage.initialize({ allowCreate: true });
  await storage.batch([{ namespace: 'tasks', id: 'one', expected: undefined, value: {} }]);
  await storage.batch([{ namespace: 'tasks', id: 'one', expected: {}, remove: true }]);
  // @ts-expect-error Decrypted data must be checked by the domain repository.
  const value: string = await storage.get('tasks', 'one');
  // @ts-expect-error Batch CAS must carry an expected value.
  await storage.batch([{ namespace: 'tasks', id: 'one', value: {} }]);
  // @ts-expect-error Removal cannot also write a value.
  await storage.batch([{ namespace: 'tasks', id: 'one', expected: {}, remove: true, value: {} }]);
  // @ts-expect-error Budget reservation must be numeric.
  await storage.batch([], { minimumWrites: '1' });
  // @ts-expect-error The Vault does not expose a raw key repository through its public API.
  storage.keys;
  return value;
}
