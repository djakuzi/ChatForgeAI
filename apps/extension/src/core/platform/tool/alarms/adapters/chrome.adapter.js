'use strict';

/**
 * @param {import('../type').AlarmsPlatform} api
 * @returns {import('../type').AlarmsAdapter}
 */
function createChromeAlarmsAdapter(api) {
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
