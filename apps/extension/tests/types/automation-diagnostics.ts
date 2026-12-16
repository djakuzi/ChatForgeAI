import { createControllerStatus } from '../../src/app/domain/automation/runtime/controller-status';
import { createAutomationLog } from '../../src/app/domain/automation/runtime/log';
import { createSessionReporter } from '../../src/app/domain/automation/runtime/reporter';
import type {
  ControllerStatusOptions,
  SessionSnapshot,
} from '../../src/app/domain/automation/runtime/controller-status.type';
import type { AutomationLogOptions } from '../../src/app/domain/automation/runtime/log.type';
import type { SessionReporterOptions } from '../../src/app/domain/automation/runtime/reporter.type';

declare const logOptions: AutomationLogOptions;
declare const statusOptions: ControllerStatusOptions;
declare const reporterOptions: SessionReporterOptions;

export function checkDiagnostics() {
  const log = createAutomationLog(logOptions);
  log.add('ready', false, 'success');
  const revision: number = log.snapshot().logRevision;
  const controller = createControllerStatus({ ...statusOptions, log });
  const snapshot: SessionSnapshot = controller.snapshot();
  const reporter = createSessionReporter({ ...reporterOptions, snapshot: controller.snapshot });
  reporter.report();
  const sequence: number = reporter.sequence();
  const status = controller.status({ logRevision: revision, logLimit: 50 });
  if (!status.rejected) {
    const turn: string | null = status.currentTurnKey;
    void turn;
  }
  // @ts-expect-error Diagnostic logs are not part of the worker snapshot.
  snapshot.logs;
  // @ts-expect-error Live DOM references are not part of the worker snapshot.
  snapshot.editor;
  // @ts-expect-error Privacy-denied status has no settings.
  status.settings;
  // @ts-expect-error Incremental log reads may omit the entries.
  const entries = log.snapshot().logs.length;
  // @ts-expect-error Unknown log severity.
  log.add('ready', false, 'critical');
  return { sequence, entries };
}
