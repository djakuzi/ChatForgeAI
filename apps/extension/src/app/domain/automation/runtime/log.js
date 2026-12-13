'use strict';

// Own bounded diagnostic entries and their incremental read contract.
/**
 * @param {import('./log.type').AutomationLogOptions} options
 * @returns {import('./log.type').AutomationLog}
 */
function createAutomationLog({ instanceId, getSettings }) {
  /** @type {import('./log.type').LogEntry[]} */
  const logs = [];
  let logRevision = 0;

  /**
   * @param {string} message
   * @param {boolean} [detail]
   * @param {import('./log.type').LogLevel} [level]
   */
  function add(message, detail = false, level = detail ? 'debug' : 'info') {
    const settings = getSettings();
    if (detail && !settings.debug) return;
    logs.push({ time: Date.now(), message, level });
    logRevision++;
    while (logs.length > settings.logLimit) logs.shift();
  }

  function clear() {
    logs.length = 0;
    logRevision++;
  }

  /** @param {import('./log.type').LogReadOptions} [options] */
  function snapshot(options = {}) {
    return {
      logRevision,
      logCount: logs.length,
      ...(options.logInstanceId === instanceId && options.logRevision === logRevision
        ? {}
        : { logs: logs.slice(-Math.max(1, Math.min(1000, Number(options.logLimit) || 1000))) }),
    };
  }

  return Object.freeze({ add, clear, snapshot });
}
