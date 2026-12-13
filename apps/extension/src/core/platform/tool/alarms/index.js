'use strict';

const ToolAlarms = Object.freeze({
  create: (api) => createAlarmsTool(createChromeAlarmsAdapter(api)),
});
