import { RUN_STATE_LABELS } from '../settings/settings';
import { activeMode } from './model';
import type { ManagerSession } from './type';

export function summarizeManagerSession(input: unknown): ManagerSession {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw Error('Invalid session snapshot');
  const status = input as Record<string, unknown>;
  const mode = activeMode(status.mode) ? status.mode : 'stopped';
  const stateCode =
    typeof status.stateCode === 'string' && Object.hasOwn(RUN_STATE_LABELS, status.stateCode)
      ? (status.stateCode as keyof typeof RUN_STATE_LABELS)
      : null;
  const waiting = status.smartWaiting as Record<string, unknown> | null | undefined;
  const recovery = status.technicalRecovery as Record<string, unknown> | null | undefined;
  const timestamp = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;
  return {
    mode,
    phase: String(status.phase || '').slice(0, 160),
    stateCode,
    stopCode: typeof status.stopCode === 'string' ? status.stopCode.slice(0, 40) : null,
    startedAt: timestamp(status.startedAt),
    endedAt: timestamp(status.endedAt),
    deadlineAt: timestamp(status.deadlineAt),
    nextActionAt: timestamp(status.nextActionAt),
    recoveryChecks: Number(status.recoveryChecks) || 0,
    reason: status.reason ? String(status.reason).slice(0, 300) : null,
    route: String(status.route || '').slice(0, 500),
    iterations: Number(status.iterations) || 0,
    maxIterations: Number(status.maxIterations) || 0,
    attemptUncertain: Boolean(status.attemptUncertain),
    ...(mode === 'running' && waiting && typeof waiting === 'object'
      ? {
          smartWaiting: {
            dueAt: Number(waiting.dueAt) || 0,
            check: Number(waiting.check) || 0,
            limit: Number(waiting.limit) || 0,
          },
        }
      : {}),
    ...(mode === 'running' && recovery && typeof recovery === 'object'
      ? {
          technicalRecovery: {
            reason: String(recovery.reason || '').slice(0, 100),
            dueAt: Number(recovery.dueAt) || 0,
            check: Number(recovery.check) || 0,
            limit: Number(recovery.limit) || 0,
          },
        }
      : {}),
    ...(status.mode === 'paused' && status.smartHold
      ? { smartHold: true, canResume: Boolean(status.canResume) }
      : {}),
    instanceId: String(status.instanceId || '').slice(0, 100),
    reportSequence: Number(status.reportSequence) || 0,
  };
}
