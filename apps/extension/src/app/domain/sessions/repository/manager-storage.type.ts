import type { ManagerConfig, ManagerDataPatch, ManagerMessageRuntime } from '../type';

// Existing data may contain older profile/settings shapes. The repository
// validates the collection envelope, not every nested legacy record.
export type ManagerStoredData = Required<Omit<ManagerDataPatch, 'managerConfig'>> & {
  managerConfig: Partial<ManagerConfig>;
};

export type ManagerStorageRecord = {
  version: 1;
  revision: number;
  data: ManagerStoredData;
};

export type ManagerStorageVault = {
  initialize: (options: { allowCreate: boolean }) => Promise<unknown>;
  get: (namespace: string, id: string) => Promise<unknown>;
  set: (namespace: string, id: string, value: unknown) => Promise<unknown>;
};

export type ManagerStorageOptions = {
  admission: {
    capture: () => Promise<number | null>;
    authorize: (revision: number) => Promise<boolean>;
  };
  lifecycle: { authorize: (revision: number) => Promise<boolean> };
  legacy: {
    get: (keys: string[]) => Promise<Record<string, unknown>>;
    set: (values: Record<string, unknown>) => Promise<unknown>;
    remove: (keys: string[]) => Promise<unknown>;
  };
  vault: (authorize: () => Promise<boolean>) => ManagerStorageVault;
  lockApi: { request: <T>(name: string, action: () => Promise<T>) => Promise<T> };
};

export type ManagerStorage = Readonly<{
  get: (revision?: number | null) => Promise<ManagerStoredData>;
  set: (patch: ManagerDataPatch, revision?: number | null) => Promise<ManagerStoredData>;
}>;

export type ManagerStorageReply =
  | { ok: false }
  | {
      ok: true;
      data:
        | Pick<ManagerStoredData, 'chatProfiles' | 'savedProfiles'>
        | Pick<ManagerStoredData, 'chatHistory'>;
    };

export type ManagerStorageRuntime = ManagerMessageRuntime<ManagerStorageReply>;
