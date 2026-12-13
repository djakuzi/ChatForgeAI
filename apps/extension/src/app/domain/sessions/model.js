'use strict';

/** @param {string | null | undefined} url */
function chatRoute(url) {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, '') || '/';
    if (parsed.origin !== 'https://chatgpt.com') return null;
    return /^\/(?:c\/[^/]+|g\/[^/]+(?:\/c\/[^/]+)?)$/.test(path) || path === '/' ? path : null;
  } catch {
    return null;
  }
}
/**
 * @param {string | null | undefined} route
 * @param {string | number} tabId
 */
function sessionKey(route, tabId) {
  const match = route?.match(/\/c\/([^/]+)$/);
  if (!match) return 'tab:' + tabId;
  try {
    const id = decodeURIComponent(match[1]);
    return id.startsWith('local-chatgpt:') ? 'tab:' + tabId : 'chat:' + id;
  } catch {
    return 'chat:' + match[1];
  }
}
/**
 * @param {unknown} mode
 * @returns {mode is import('./type').ActiveRunMode}
 */
function activeMode(mode) {
  return mode === 'starting' || mode === 'running' || mode === 'paused';
}
/**
 * @param {unknown} [input]
 * @returns {import('./type').ManagerConfig}
 */
function managerConfig(input = {}) {
  const value = /** @type {{limit?: unknown, stagger?: unknown} | null} */ (input);
  const limit = Number(value?.limit);
  const stagger = Number(value?.stagger);
  return {
    limit: Number.isInteger(limit) && limit >= 1 && limit <= 20 ? limit : 3,
    stagger: Number.isInteger(stagger) && stagger >= 0 && stagger <= 60000 ? stagger : 2000,
  };
}
/**
 * @param {Partial<import('../automation/runtime/type').AutomationSettings> | null | undefined} globalSettings
 * @param {Partial<import('../automation/runtime/type').AutomationSettings> | null | undefined} overrides
 * @returns {import('../automation/runtime/type').AutomationSettings}
 */
function automationSettings(globalSettings, overrides) {
  const merged = { ...DEFAULTS, ...globalSettings, ...overrides };
  merged.theme = globalSettings?.theme || DEFAULTS.theme;
  const keys = /** @type {(keyof typeof DEFAULTS)[]} */ (Object.keys(DEFAULTS));
  // Preserve the existing key projection. Callers still validate the merged values.
  return /** @type {import('../automation/runtime/type').AutomationSettings} */ (
    Object.fromEntries(keys.map((key) => [key, merged[key]]))
  );
}
/**
 * @template T
 * @param {readonly T[]} queue
 * @param {Record<string, {mode?: unknown}>} sessions
 * @param {number} limit
 * @returns {T | null}
 */
function queueCandidate(queue, sessions, limit) {
  if (Object.values(sessions).filter((item) => activeMode(item.mode)).length >= limit) return null;
  return queue[0] || null;
}

/**
 * @param {import('./type').RunHistoryCandidate} item
 * @returns {import('./type').RunOutcome}
 */
function runOutcome(item) {
  if (item.attemptUncertain) return 'attention';
  if (item.stopCode === 'completed' || item.stateCode === 'completed') return 'completed';
  if (
    item.stateCode === 'limit' ||
    item.stopCode === 'time_limit' ||
    item.stopCode === 'iteration_limit'
  )
    return 'limit';
  if (item.stateCode === 'attention' || item.stateCode === 'error') return 'attention';
  if (
    !item.stopCode &&
    !item.stateCode &&
    /стоп-слово|Smart Task: задача завершена/i.test(String(item.reason || ''))
  )
    return 'completed';
  return 'other';
}

/** @param {readonly import('./type').RunHistoryCandidate[]} history */
function historyStats(history) {
  const stats = {
    total: history.length,
    completed: 0,
    limit: 0,
    attention: 0,
    other: 0,
    iterations: 0,
    duration: 0,
    timed: 0,
    recoveryChecks: 0,
  };
  for (const item of history) {
    stats[runOutcome(item)]++;
    stats.iterations += Math.max(0, Number(item.iterations) || 0);
    stats.recoveryChecks += Math.max(0, Number(item.recoveryChecks) || 0);
    if (
      typeof item.startedAt === 'number' &&
      typeof item.endedAt === 'number' &&
      Number.isFinite(item.startedAt) &&
      Number.isFinite(item.endedAt) &&
      item.endedAt >= item.startedAt
    ) {
      stats.duration += item.endedAt - item.startedAt;
      stats.timed++;
    }
  }
  return stats;
}

// A transport reply is not proof of an effect. Check the minimum status shape
// before recording a session; other fields are normalized by Session Service.
/**
 * @param {unknown} input
 * @param {string} fallback
 * @returns {Record<string, unknown>}
 */
function requireManagerStatusReply(input, fallback) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error(fallback);
  const reply = /** @type {Record<string, unknown>} */ (input);
  if (reply.rejected) throw Error(String(reply.reason || fallback));
  if (!activeMode(reply.mode) && reply.mode !== 'stopped') throw Error(fallback);
  return reply;
}
