import type { ChatContext } from '../../../../core/integrations/chatgpt/type';
import type {
  ControllerStatus,
  ControllerStatusOptions,
  ControllerStatusResult,
  SessionSnapshot,
} from './controller-status.type';
import type { LogReadOptions } from './log.type';

// Keep the worker snapshot and public diagnostic status on their existing contracts.
export function createControllerStatus({
  run,
  generationService,
  recoveryService,
  submissionService,
  timers,
  path,
  isPrivacyHalted,
  timeExpired,
  report,
  context,
  instanceId,
  getReportSequence,
  log,
  getPathname,
  checks,
  smartTaskContinuationPrompt,
}: ControllerStatusOptions): ControllerStatus {
  function smartWaiting() {
    const plan = generationService.pending()?.smartPlan;
    if (run.mode !== 'running' || run.phase !== 'Smart Task: ожидание события' || !plan) return {};
    return {
      smartWaiting: {
        dueAt: plan.dueAt,
        check: plan.decision.nextState.waitChecks,
        limit: run.settings.smartWaitChecks,
      },
    };
  }
  function recoveryStatus() {
    const recovery = recoveryService.current();
    return run.mode === 'running' && recovery
      ? {
          technicalRecovery: {
            reason: recovery.reason,
            dueAt: recovery.dueAt,
            check: recovery.check,
            limit: run.settings.smartRecoveryChecks,
          },
        }
      : {};
  }
  function snapshot(): SessionSnapshot {
    return {
      mode: run.mode,
      phase: run.phase,
      stateCode:
        run.mode === 'paused'
          ? run.smartHold
            ? 'attention'
            : 'paused'
          : run.mode === 'stopped' && run.attemptUncertain
            ? 'attention'
            : run.stateCode,
      stopCode: run.stopCode,
      startedAt: run.startedAt,
      endedAt: run.endedAt,
      deadlineAt: run.deadlineAt,
      nextActionAt: run.mode === 'running' ? timers.scheduledAt() : null,
      recoveryChecks: recoveryService.checks(),
      reason: run.reason,
      iterations: run.iterations,
      maxIterations: run.settings.maxIterations,
      route: run.boundPath || path().path,
      attemptUncertain: run.attemptUncertain || submissionService.current()?.phase === 'submitted',
      ...smartWaiting(),
      ...recoveryStatus(),
      ...(run.smartHold ? { smartHold: true, canResume: generationService.hasWork() } : {}),
      ...(run.restoredTurn ? { restored: true } : {}),
    };
  }
  function status(options: LogReadOptions = {}): ControllerStatusResult {
    if (isPrivacyHalted())
      return { mode: 'stopped', rejected: true, reason: 'Обработка данных остановлена.' };
    if (run.mode !== 'stopped') timeExpired();
    report();
    let ctx: ChatContext | undefined;
    try {
      ctx = context();
    } catch {}
    return {
      ...snapshot(),
      currentTurnKey: ctx?.key || null,
      canRestoreTurn: Boolean(ctx?.state === 'complete' && !ctx.busy),
      instanceId,
      reportSequence: getReportSequence(),
      verified: run.verified,
      ...log.snapshot(options),
      route: ctx?.route.path || getPathname(),
      checks: ctx ? checks(ctx) : [],
      settings: {
        automationMode: run.settings.automationMode,
        message: run.settings.message,
        delay: run.settings.delay,
        stopWord: run.settings.stopWord,
        maxRunMinutes: run.settings.maxRunMinutes,
        smartCompletedMarker: run.settings.smartCompletedMarker,
        smartStrategy: run.settings.smartStrategy,
        smartStartEnabled: run.settings.smartStartEnabled,
        ...(run.mode !== 'stopped' && run.settings.automationMode === 'smart'
          ? { smartContinuation: smartTaskContinuationPrompt('TASK_CONTINUE', run.settings) }
          : {}),
      },
    };
  }

  return Object.freeze({ snapshot, status });
}
