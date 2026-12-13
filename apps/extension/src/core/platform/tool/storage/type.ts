// Persisted data is untrusted until the owning repository validates it.
export type StorageRecord = Readonly<{
  read: () => Promise<unknown>;
  write: (value: unknown) => Promise<void>;
}>;
