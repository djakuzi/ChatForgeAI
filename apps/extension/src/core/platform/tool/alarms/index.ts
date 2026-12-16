import type { AlarmsAdapter, AlarmsFactory, AlarmsPlatform, AlarmsTool } from './type';

export function createChromeAlarmsAdapter(api: AlarmsPlatform): AlarmsAdapter {
  return {
    create: (name, details) => api.alarms.create(name, details),
    clear: (name) => api.alarms.clear(name),
    onAlarm(listener) {
      const event = api.alarms.onAlarm;
      event.addListener(listener);
      return () => event.removeListener(listener);
    },
  };
}

// Scheduling policy belongs to the caller. Only one-shot alarms are exposed.
export function createAlarmsTool(adapter: AlarmsAdapter): AlarmsTool {
  return Object.freeze<AlarmsTool>({
    scheduleOnce: (name, when) => adapter.create(name, { when }),
    clear: (name) => adapter.clear(name),
    onAlarm: (listener) => adapter.onAlarm(listener),
  });
}

export const ToolAlarms: AlarmsFactory = Object.freeze<AlarmsFactory>({
  create: (api) => createAlarmsTool(createChromeAlarmsAdapter(api)),
});

export type { AlarmEvent, AlarmsTool, AlarmsAdapter, AlarmsPlatform, AlarmsFactory } from './type';
