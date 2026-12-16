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

export type VaultInitializingMetadata = { version: 1; state: 'initializing' };

export type VaultReadyMetadata = {
  version: 1;
  state: 'ready';
  fingerprint: string;
  writes: number;
};

export type VaultMetadata = VaultInitializingMetadata | VaultReadyMetadata;

export type VaultBatchChange = {
  namespace: string;
  id: string;
  expected: unknown;
} & ({ remove: true; value?: never } | { remove?: never; value: unknown });

export type VaultBatchOptions = {
  beforeCommit?: () => unknown;
  minimumWrites?: number;
};

export type VaultLockApi = {
  request: <T>(name: string, action: () => Promise<T>) => Promise<T>;
};

export type SecureStorage = Readonly<{
  initialize: (options?: VaultInitialization) => Promise<void>;
  get: (namespace: string, id: string) => Promise<unknown>;
  set: (namespace: string, id: string, value: unknown) => Promise<void>;
  batch: (changes: VaultBatchChange[], options?: VaultBatchOptions) => Promise<void>;
  remove: (namespace: string, id: string) => Promise<void>;
}>;
