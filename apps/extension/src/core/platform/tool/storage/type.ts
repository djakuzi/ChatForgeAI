// Persisted data is untrusted until the owning repository validates it.
export type StorageRecord = Readonly<{
  read: () => Promise<unknown>;
  write: (value: unknown) => Promise<void>;
}>;

export type StorageAdapter = Readonly<{
  read: (key: string) => Promise<unknown>;
  write: (key: string, value: unknown) => Promise<void>;
}>;

export type SessionStorageArea = {
  get: (key: string) => Promise<Record<string, unknown>>;
  set: (values: Record<string, unknown>) => Promise<void>;
};

export type StorageFactory = Readonly<{
  createSessionRecord: (key: string) => StorageRecord;
}>;
