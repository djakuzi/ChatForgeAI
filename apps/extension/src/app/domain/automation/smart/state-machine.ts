import { smartMissingPolicy } from '../../settings/settings';
import type {
  SmartDecision,
  SmartDecisionArgs,
  SmartDecisionOptions,
  SmartState,
  SmartStatus,
} from '../runtime/type';

// Pure decisions: no timers, DOM, storage or implicit user authorization.
export const SMART_TASK_LIMITS = Object.freeze({
  waitDelays: Object.freeze([15000, 30000, 60000, 120000, 120000]),
  maxWaitMs: 600000,
  maxWaitChecks: 5,
  maxErrorRetries: 2,
  maxStatusClarifications: 1,
});

export function smartTaskInitialState(): SmartState {
  return {
    waitingSince: null,
    waitChecks: 0,
    errorRetries: 0,
    clarifications: 0,
    responseHistory: [],
  };
}

// Evaluate once for a new stable response. The caller commits nextState only
// after the planned action is accepted; a timer/DOM mutation is not a new turn.
export function smartTaskDecision(
  status: SmartStatus,
  state: SmartState,
  { now, iterations, maxIterations, settings = {}, response }: SmartDecisionOptions,
): SmartDecision {
  const limits = {
    maxWaitMs: (settings.smartWaitMinutes ?? 10) * 60000,
    maxWaitChecks: settings.smartWaitChecks ?? SMART_TASK_LIMITS.maxWaitChecks,
    maxErrorRetries: settings.smartErrorRetries ?? SMART_TASK_LIMITS.maxErrorRetries,
    maxStatusClarifications:
      settings.smartClarifications ?? SMART_TASK_LIMITS.maxStatusClarifications,
  };
  const nextState = { ...state };
  const result = (...[action, reason, delay = 0]: SmartDecisionArgs): SmartDecision =>
    ({ action, reason, delay, nextState }) as SmartDecision;
  if (status !== 'TASK_WAITING') {
    nextState.waitingSince = null;
    nextState.waitChecks = 0;
  }
  if (status === 'DISABLED_SAFETY') return result('pause', 'disabled_safety');
  if (status === 'TASK_COMPLETED') return result('stop', 'completed');
  if (status === 'TASK_BLOCKED') return result('stop', 'blocked');
  if (status === 'TASK_CONFIRMATION' && settings.smartConfirmationReaction !== 'other_work')
    return result('pause', 'confirmation');
  if (status === 'TASK_NEEDS_INPUT' && settings.smartInputReaction !== 'other_work')
    return result('pause', 'input');
  if (iterations >= maxIterations) return result('stop', 'iteration_limit');

  if (
    status === 'TASK_CONTINUE' ||
    status === 'TASK_CONFIRMATION' ||
    status === 'TASK_NEEDS_INPUT' ||
    (status === 'NO_STATUS' && smartMissingPolicy(settings) === 'continue')
  ) {
    if (typeof response === 'string' && response.trim()) {
      const normalized = response.trim().replace(/\s+/g, ' ');
      let hash = 2166136261;
      for (let i = 0; i < normalized.length; i++)
        hash = Math.imul(hash ^ normalized.charCodeAt(i), 16777619);
      const history = [...(state.responseHistory || []).slice(-5), hash >>> 0];
      nextState.responseHistory = history;
      const last = history.slice(-3);
      if (
        (last.length === 3 && last.every((value) => value === last[0])) ||
        (history.length === 6 && history.slice(2).every((value, i) => value === history[i]))
      )
        return result('pause', 'response_loop');
    }
    return result(
      'send',
      status === 'TASK_CONFIRMATION' || status === 'TASK_NEEDS_INPUT' ? 'other_work' : 'continue',
    );
  }
  nextState.responseHistory = [];
  if (
    status === 'NO_STATUS' &&
    (smartMissingPolicy(settings) === 'pause' || settings.smartDisabledMarkers?.length === 7)
  )
    return result('pause', 'unknown_status');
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
