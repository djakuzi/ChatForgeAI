// The repository checks the attempt envelope, not the nested checkpoint.
export type SmartJournalEntry = {
  state: 'reserved' | 'confirmed' | 'reviewed';
  attemptId: string;
  turnKey: string;
  at: number;
  checkpoint?: unknown;
  checkpointPrivacyRevision?: unknown;
};

export type SmartJournalData = Record<string, SmartJournalEntry>;

export type SmartJournalRecord = {
  version: 1;
  revision: number;
  data: SmartJournalData;
};

export type SmartJournalVault = {
  initialize: (options: { allowCreate: boolean }) => Promise<unknown>;
  get: (namespace: string, id: string) => Promise<unknown>;
  set: (namespace: string, id: string, value: unknown) => Promise<unknown>;
};

export type SmartJournalStorageOptions = {
  admission: { authorize: (revision: number) => Promise<boolean> };
  lifecycle: { authorize: (revision: number) => Promise<boolean> };
  legacy: {
    get: (keys: string[]) => Promise<Record<string, unknown>>;
    set: (values: Record<string, unknown>) => Promise<unknown>;
    remove: (keys: string[]) => Promise<unknown>;
  };
  vault: (authorize: () => Promise<boolean>) => SmartJournalVault;
  lockApi: { request: <T>(name: string, action: () => Promise<T>) => Promise<T> };
};

export type SmartJournalStorage = Readonly<{
  get: (revision: number) => Promise<SmartJournalRecord>;
  set: (
    revision: number,
    expectedRevision: number,
    data: SmartJournalData,
  ) => Promise<SmartJournalRecord>;
}>;
