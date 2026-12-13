'use strict';

function chatRoute(url) {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, '') || '/';
    if (parsed.origin !== 'https://chatgpt.com') return null;
    return /^\/(?:c\/[^/]+|g\/[^/]+(?:\/c\/[^/]+)?)$/.test(path) || path === '/' ? path : null;
  } catch {
    return null;
  }
}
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
function activeMode(mode) {
  return ['starting', 'running', 'paused'].includes(mode);
}
function managerConfig(input = {}) {
  const limit = Number(input?.limit);
  const stagger = Number(input?.stagger);
  return {
    limit: Number.isInteger(limit) && limit >= 1 && limit <= 20 ? limit : 3,
    stagger: Number.isInteger(stagger) && stagger >= 0 && stagger <= 60000 ? stagger : 2000,
  };
}
function automationSettings(globalSettings, overrides) {
  const merged = { ...DEFAULTS, ...globalSettings, ...overrides };
  merged.theme = globalSettings?.theme || DEFAULTS.theme;
  return Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, merged[key]]));
}
function queueCandidate(queue, sessions, limit) {
  if (Object.values(sessions).filter((item) => activeMode(item.mode)).length >= limit) return null;
  return queue[0] || null;
}

function runOutcome(item) {
  if (item.attemptUncertain) return 'attention';
  if (item.stopCode === 'completed' || item.stateCode === 'completed') return 'completed';
  if (item.stateCode === 'limit' || ['time_limit', 'iteration_limit'].includes(item.stopCode))
    return 'limit';
  if (['attention', 'error'].includes(item.stateCode)) return 'attention';
  if (
    !item.stopCode &&
    !item.stateCode &&
    /стоп-слово|Smart Task: задача завершена/i.test(item.reason || '')
  )
    return 'completed';
  return 'other';
}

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
