import {
  createVaultCrypto,
  createVaultKeyRepository,
} from '../../src/core/platform/storage/vault/index';

export async function checkVaultCrypto() {
  const vault = createVaultCrypto();
  const { session, keyset } = await vault.create();
  const repository = createVaultKeyRepository(vault);
  const record = await session.seal('tasks', 'one', { value: 1 });
  const restored = await repository.load();
  await restored.open('tasks', 'one', record);
  // @ts-expect-error Namespace and ID are strings.
  await session.index('tasks', 1);
  // @ts-expect-error Ciphertext schema uses version 2.
  record.version = 1;
  // @ts-expect-error Decoded data is unknown until checked by the repository.
  const value: { value: number } = await session.open('tasks', 'one', record);
  // @ts-expect-error Key creation requires explicit boolean permission.
  await repository.load({ allowCreate: 'true' });
  // @ts-expect-error Native keys are not strings.
  const key: string = keyset.dataKey;
  return { value, key };
}
