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
