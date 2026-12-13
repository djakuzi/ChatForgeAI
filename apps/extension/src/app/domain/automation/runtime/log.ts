import type {
  AutomationLog,
  AutomationLogOptions,
  LogEntry,
  LogLevel,
  LogReadOptions,
  LogSnapshot,
} from './log.type';

// Own bounded diagnostic entries and their incremental read contract.
export function createAutomationLog({
  instanceId,
  getSettings,
}: AutomationLogOptions): AutomationLog {
  const logs: LogEntry[] = [];
  let logRevision = 0;

  function add(message: string, detail = false, level: LogLevel = detail ? 'debug' : 'info') {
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

  function snapshot(options: LogReadOptions = {}): LogSnapshot {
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
