'use strict';

function summarizeManagerSession(status) {
  return {
    mode: ['starting', 'running', 'paused', 'stopped'].includes(status.mode)
      ? status.mode
      : 'stopped',
    phase: String(status.phase || '').slice(0, 160),
    stateCode: Object.hasOwn(RUN_STATE_LABELS, status.stateCode) ? status.stateCode : null,
    stopCode: typeof status.stopCode === 'string' ? status.stopCode.slice(0, 40) : null,
    startedAt: Number.isFinite(status.startedAt) ? status.startedAt : null,
    endedAt: Number.isFinite(status.endedAt) ? status.endedAt : null,
    deadlineAt: Number.isFinite(status.deadlineAt) ? status.deadlineAt : null,
    nextActionAt: Number.isFinite(status.nextActionAt) ? status.nextActionAt : null,
    recoveryChecks: Number(status.recoveryChecks) || 0,
    reason: status.reason ? String(status.reason).slice(0, 300) : null,
    route: String(status.route || '').slice(0, 500),
    iterations: Number(status.iterations) || 0,
    maxIterations: Number(status.maxIterations) || 0,
    attemptUncertain: Boolean(status.attemptUncertain),
    ...(status.mode === 'running' && status.smartWaiting
      ? {
          smartWaiting: {
            dueAt: Number(status.smartWaiting.dueAt) || 0,
            check: Number(status.smartWaiting.check) || 0,
            limit: Number(status.smartWaiting.limit) || 0,
          },
        }
      : {}),
    ...(status.mode === 'running' && status.technicalRecovery
      ? {
          technicalRecovery: {
            reason: String(status.technicalRecovery.reason || '').slice(0, 100),
            dueAt: Number(status.technicalRecovery.dueAt) || 0,
            check: Number(status.technicalRecovery.check) || 0,
            limit: Number(status.technicalRecovery.limit) || 0,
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
