import type { AutomationSettings } from '../automation/runtime/type';
import type { PrivacyAdmission, PrivacyConsentOptions } from '../privacy/type';
import type { ManagerMessageRuntime } from '../sessions/type';

export type SettingsValue = { settings: AutomationSettings; revision: number };

export type ProtectedSettingsRecord = SettingsValue & {
  version: 1;
  sourcePresent: boolean;
};

export type SettingsOperation =
  | { action: 'get' }
  | { action: 'set'; settings: AutomationSettings; expectedRevision: number };

export type SettingsLegacyStorage = {
  get: (keys: string | string[]) => Promise<Record<string, unknown>>;
  set: (values: Record<string, unknown>) => Promise<unknown>;
};

export type SettingsVault = {
  get: (namespace: string, id: string) => Promise<unknown>;
  set: (namespace: string, id: string, value: unknown) => Promise<unknown>;
};

export type SettingsRepositoryOptions = {
  storage: SettingsVault;
  legacy: SettingsLegacyStorage & { remove: (key: string) => Promise<unknown> };
  defaults: Readonly<AutomationSettings>;
  validate: (value: unknown) => unknown;
  authorize: () => boolean | Promise<boolean>;
  lockApi?: PrivacyConsentOptions['lockApi'];
};

export type SettingsRepository = Readonly<{
  migrate: () => Promise<SettingsValue>;
  get: () => Promise<SettingsValue>;
  set: (settings: Partial<AutomationSettings>, expectedRevision: number) => Promise<SettingsValue>;
}>;

export type SettingsAccessOptions = {
  admission: PrivacyAdmission;
  lifecycle: { authorize: (revision: number) => Promise<boolean> };
  legacy: SettingsLegacyStorage;
  protectedRepository: (authorize: () => Promise<boolean>) => {
    repository: Pick<SettingsRepository, 'migrate' | 'set'>;
    storage: { initialize: (options: { allowCreate: boolean }) => Promise<unknown> };
  };
  lockApi: NonNullable<PrivacyConsentOptions['lockApi']>;
};

// Incoming write fields are deliberately unknown until execute validates them.
export type SettingsAccess = Readonly<{
  get: (revision?: number | null) => Promise<SettingsValue>;
  set: (revision: number, settings: unknown, expectedRevision: unknown) => Promise<SettingsValue>;
}>;

export type SettingsReply = ({ ok: true } & SettingsValue) | { ok: false };

export type SettingsRuntime = ManagerMessageRuntime<SettingsReply>;
