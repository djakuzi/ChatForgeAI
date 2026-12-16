import type { AddLog, AutomationSettings } from './type';

export type LogLevel = NonNullable<Parameters<AddLog>[2]>;

export type LogEntry = {
  time: number;
  message: string;
  level: LogLevel;
};

export type LogReadOptions = {
  logInstanceId?: string;
  logRevision?: number;
  logLimit?: number | string;
};

export type LogSnapshot = {
  logRevision: number;
  logCount: number;
  logs?: LogEntry[];
};

export type AutomationLogOptions = {
  instanceId: string;
  getSettings: () => Pick<AutomationSettings, 'debug' | 'logLimit'>;
};

export type AutomationLog = Readonly<{
  add: AddLog;
  clear: () => void;
  snapshot: (options?: LogReadOptions) => LogSnapshot;
}>;
