'use strict';

// Pure decisions: no timers, DOM, storage or implicit user authorization.
var SMART_TASK_LIMITS = Object.freeze({
  waitDelays: Object.freeze([15000, 30000, 60000, 120000, 120000]),
  maxWaitMs: 600000,
  maxWaitChecks: 5,
  maxErrorRetries: 2,
  maxStatusClarifications: 1,
});

function smartTaskInitialState() {
  return { waitingSince: null, waitChecks: 0, errorRetries: 0, clarifications: 0 };
}

// Evaluate once for a new stable response. The caller commits nextState only
// after the planned action is accepted; a timer/DOM mutation is not a new turn.
function smartTaskDecision(status, state, { now, iterations, maxIterations, settings = {} }) {
  const limits = {
    maxWaitMs: (settings.smartWaitMinutes ?? 10) * 60000,
    maxWaitChecks: settings.smartWaitChecks ?? SMART_TASK_LIMITS.maxWaitChecks,
    maxErrorRetries: settings.smartErrorRetries ?? SMART_TASK_LIMITS.maxErrorRetries,
    maxStatusClarifications:
      settings.smartClarifications ?? SMART_TASK_LIMITS.maxStatusClarifications,
  };
  const nextState = { ...state };
  const result = (action, reason, delay = 0) => ({ action, reason, delay, nextState });
  if (status === 'TASK_COMPLETED') return result('stop', 'completed');
  if (status === 'TASK_BLOCKED') return result('stop', 'blocked');
  if (status === 'TASK_CONFIRMATION') return result('pause', 'confirmation');
  if (status === 'TASK_NEEDS_INPUT') return result('pause', 'input');
  if (iterations >= maxIterations) return result('stop', 'iteration_limit');

  if (status !== 'TASK_WAITING') {
    nextState.waitingSince = null;
    nextState.waitChecks = 0;
  }
  if (status === 'TASK_CONTINUE') return result('send', 'continue');
  if (status === 'NO_STATUS') {
    const policy = smartMissingPolicy(settings);
    if (policy === 'continue') return result('send', 'continue');
    if (policy === 'pause') return result('pause', 'unknown_status');
  }
  if (status === 'TASK_WAITING') {
    nextState.waitingSince ??= now;
    const delay =
      Math.min(
        (settings.smartWaitInitial ?? 15) * 2 ** nextState.waitChecks,
        settings.smartWaitMax ?? 120,
      ) * 1000;
    if (
      nextState.waitChecks >= limits.maxWaitChecks ||
      now + delay - nextState.waitingSince > limits.maxWaitMs
    )
      return result('pause', 'wait_limit');
    nextState.waitChecks++;
    return result('wait', 'waiting', delay);
  }
  // Retry and clarification budgets apply to the entire run, not alternating statuses.
  if (status === 'TASK_ERROR') {
    if (nextState.errorRetries >= limits.maxErrorRetries) return result('pause', 'retry_limit');
    nextState.errorRetries++;
    return result('send', 'recover');
  }
  if (nextState.clarifications >= limits.maxStatusClarifications)
    return result('pause', 'unknown_status');
  nextState.clarifications++;
  return result('send', 'clarify');
}
