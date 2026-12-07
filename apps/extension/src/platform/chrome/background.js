'use strict';
// Serialize leases even if the worker is suspended between requests.
let queue = Promise.resolve();
function serialized(fn) {
  const result = queue.then(fn, fn);
  queue = result.catch(() => {});
  return result;
}
async function locks() {
  return (await chrome.storage.session.get('locks')).locks || {};
}
async function isAlive(tabId, token) {
  try {
    const r = await chrome.tabs.sendMessage(tabId, { type: 'LEASE_PING', token });
    return r?.alive !== false;
  } catch (error) {
    // A missing receiver means the previous content script no longer exists.
    if (/Receiving end does not exist/i.test(error?.message || '')) return false;
    try {
      await chrome.tabs.get(tabId);
      return true;
    } catch {
      return false;
    }
  }
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    !['LOCK_ACQUIRE', 'LOCK_MOVE', 'LOCK_RELEASE'].includes(message?.type) ||
    !sender.tab?.id ||
    sender.frameId !== 0
  )
    return;
  serialized(async () => {
    const tabId = sender.tab.id,
      all = await locks(),
      token = message.token;
    if (typeof token !== 'string') return { ok: false };
    if (message.type === 'LOCK_RELEASE') {
      let changed = false;
      for (const [key, lease] of Object.entries(all)) {
        if (lease.tabId === tabId && lease.token === token) {
          delete all[key];
          changed = true;
        }
      }
      if (changed) await chrome.storage.session.set({ locks: all });
      return { ok: true };
    }
    if (typeof message.key !== 'string' || !message.key || message.key.length > 500)
      return { ok: false };
    const current = all[message.key];
    if (current && !(current.tabId === tabId && current.token === token)) {
      if (await isAlive(current.tabId, current.token))
        return { ok: false, reason: 'Этот чат уже запущен в другой вкладке' };
      delete all[message.key];
    }
    if (message.type === 'LOCK_ACQUIRE') {
      const config = managerConfig((await chrome.storage.local.get('managerConfig')).managerConfig);
      if (!all[message.key] && Object.keys(all).length >= config.limit) {
        for (const [key, lease] of Object.entries(all))
          if (!(await isAlive(lease.tabId, lease.token))) delete all[key];
        if (Object.keys(all).length >= config.limit)
          return {
            ok: false,
            reason: 'Достигнут лимит активных чатов. Остановите один из запусков.',
          };
      }
    }
    if (message.type === 'LOCK_MOVE')
      for (const [key, lease] of Object.entries(all))
        if (lease.tabId === tabId && lease.token === token) delete all[key];
    all[message.key] = { tabId, token };
    await chrome.storage.session.set({ locks: all });
    return { ok: true };
  }).then(respond, () => respond({ ok: false, reason: 'Не удалось проверить блокировку чата' }));
  return true;
});
chrome.tabs.onRemoved.addListener((tabId) =>
  serialized(async () => {
    const all = await locks();
    let changed = false;
    for (const [key, lease] of Object.entries(all)) {
      if (lease.tabId === tabId) {
        delete all[key];
        changed = true;
      }
    }
    if (changed) await chrome.storage.session.set({ locks: all });
  }),
);
