import type { ManagerMessageRuntime } from '../sessions/type';

export type PrivacyDecision = 'accepted' | 'declined' | 'revoked';

export type PrivacyDecisionRequest = {
  decision: PrivacyDecision;
  version: string;
  expectedRevision: number;
};

export type PrivacyConsentRecord = {
  policyVersion: string;
  decision: PrivacyDecision;
  revision: number;
  decidedAt: number;
};

export type PrivacyConsentState = {
  policyVersion: string;
  active: boolean;
} & (
  | { status: 'invalid'; revision: null }
  | { status: PrivacyDecision | 'required'; revision: number }
);

export type PrivacyConsentOptions = {
  storage: {
    get: (key: string) => Promise<Record<string, unknown>>;
    set: (values: Record<string, unknown>) => Promise<unknown>;
  };
  policy: { version: string; active: boolean };
  lockApi?: { request: <T>(name: string, action: () => Promise<T>) => Promise<T> };
  now?: () => number;
};

export type PrivacyConsentRepository = Readonly<{
  get: () => Promise<PrivacyConsentState>;
  authorize: (expectedRevision?: number) => Promise<boolean>;
  decide: (request: PrivacyDecisionRequest) => Promise<PrivacyConsentState>;
}>;

// Treat the persistent admission snapshot as untrusted until checked.
export type PrivacyAdmissionSource = {
  get: () => Promise<{
    active?: unknown;
    status?: unknown;
    revision?: unknown;
    stopPending?: unknown;
  }>;
  authorize: (revision: number) => Promise<boolean>;
};

export type PrivacyAdmission = Readonly<{
  capture: () => Promise<number | null>;
  authorize: (expectedRevision?: number) => Promise<boolean>;
}>;

export type PrivacyAdmissionReply = { ok: true; revision: number } | { ok: false };

export type PrivacyAdmissionRuntime = ManagerMessageRuntime<PrivacyAdmissionReply>;
