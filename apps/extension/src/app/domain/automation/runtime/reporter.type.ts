import type { ReportedSessionSnapshot, SessionSnapshot } from './controller-status.type';

export type SessionReportMessage = {
  type: 'SESSION_REPORT';
  privacyRevision: number | null;
  snapshot: ReportedSessionSnapshot;
};

export type SessionReporterOptions = {
  instanceId: string;
  canReport: () => boolean;
  snapshot: () => SessionSnapshot;
  getPrivacyRevision: () => number | null;
  send: (message: SessionReportMessage) => Promise<{ ok?: boolean } | null | undefined>;
};

export type SessionReporter = Readonly<{
  report: () => void;
  sequence: () => number;
}>;
