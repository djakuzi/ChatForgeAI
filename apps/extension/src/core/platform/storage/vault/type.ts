export type VaultCiphertext = {
  version: 2;
  iv: string;
  ciphertext: string;
};

export type VaultKeyset = {
  version: 2;
  vaultId: string;
  dataKey: CryptoKey;
  indexKey: CryptoKey;
  iv: string;
  check: string;
};

// JSON and persisted key/record inputs remain unknown until the owning layer checks them.
export type VaultSession = Readonly<{
  seal: (namespace: string, id: string, value: unknown) => Promise<VaultCiphertext>;
  open: (namespace: string, id: string, record: unknown) => Promise<unknown>;
  index: (namespace: string, id: string) => Promise<string>;
}>;

export type VaultCrypto = Readonly<{
  create: () => Promise<{ keyset: VaultKeyset; session: VaultSession }>;
  restore: (keyset: unknown) => Promise<VaultSession>;
}>;

export type VaultInitialization = { allowCreate?: boolean };

export type VaultKeyRepository = Readonly<{
  status: () => Promise<'empty' | 'present'>;
  load: (options?: VaultInitialization) => Promise<VaultSession>;
}>;
