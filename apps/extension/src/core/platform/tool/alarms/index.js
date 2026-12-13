'use strict';

/** @type {import('./type').AlarmsFactory} */
const ToolAlarms = Object.freeze({
  create: (api) => createAlarmsTool(createChromeAlarmsAdapter(api)),
});
