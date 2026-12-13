export type RecordKind = 'project' | 'task' | 'summaries';

export type OrchestratorRoot = {
  version: 1;
  generation: number;
  projectIds: string[];
};

// Data decrypted from storage is not a validated domain record.
export type RecordsReadTransaction = {
  projectIds: () => string[];
  get: (kind: RecordKind, id: string) => Promise<unknown>;
};

export type RecordsWriteTransaction = RecordsReadTransaction & {
  put: (kind: RecordKind, id: string, value: unknown) => Promise<void>;
  remove: (kind: RecordKind, id: string) => Promise<void>;
};

export type OrchestratorRecords = Readonly<{
  read: <T>(
    revision: number,
    action: (tx: RecordsReadTransaction) => T | Promise<T>,
  ) => Promise<T>;
  write: <T>(
    revision: number,
    action: (tx: RecordsWriteTransaction) => T | Promise<T>,
  ) => Promise<T>;
}>;

export type RecordEntry = {
  namespace: string;
  id: string;
  expected: unknown;
  value: unknown;
};

export type RecordChange = Omit<RecordEntry, 'value'> &
  ({ remove: true } | { value: unknown });

export type RecordsAuthorization = (revision: number) => Promise<boolean>;

export type OrchestratorRecordsOptions = {
  admission: { authorize: RecordsAuthorization };
  lifecycle: { authorize: RecordsAuthorization };
  vault: (authorize: () => Promise<boolean>) => {
    get: (namespace: string, id: string) => Promise<unknown>;
    batch: (changes: RecordChange[]) => Promise<unknown>;
  };
  lockApi: {
    request: <T>(name: string, action: () => Promise<T>) => Promise<T>;
  };
};
