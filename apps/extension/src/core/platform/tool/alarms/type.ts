import type { EventPort } from '../../event';

export type AlarmEvent = {
  name: string;
  scheduledTime: number;
  periodInMinutes?: number;
};

export type AlarmsTool = Readonly<{
  scheduleOnce: (name: string, when: number) => Promise<void>;
  clear: (name: string) => Promise<boolean>;
  onAlarm: (listener: (alarm: AlarmEvent) => void) => () => void;
}>;

export type AlarmsAdapter = Readonly<{
  create: (name: string, details: { when: number }) => Promise<void>;
  clear: AlarmsTool['clear'];
  onAlarm: AlarmsTool['onAlarm'];
}>;

export type AlarmsPlatform = {
  alarms: Pick<AlarmsAdapter, 'create' | 'clear'> & {
    onAlarm: EventPort<[AlarmEvent]>;
  };
};

export type AlarmsFactory = Readonly<{
  create: (api: AlarmsPlatform) => AlarmsTool;
}>;
