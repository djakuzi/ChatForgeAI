'use strict';

// Scheduling policy belongs to the caller. Only one-shot alarms are exposed.
/**
 * @param {import('./type').AlarmsAdapter} adapter
 * @returns {import('./type').AlarmsTool}
 */
function createAlarmsTool(adapter) {
  return Object.freeze({
    scheduleOnce: (name, when) => adapter.create(name, { when }),
    clear: (name) => adapter.clear(name),
    onAlarm: (listener) => adapter.onAlarm(listener),
  });
}
