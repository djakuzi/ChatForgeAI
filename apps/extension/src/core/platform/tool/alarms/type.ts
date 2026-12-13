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
