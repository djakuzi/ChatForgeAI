'use strict';
let tabId,
  busy = false,
  latest = null,
  requestVersion = 0,
  updating = false,
  initialized = false,
  profileKey = null,
  globalSettings = {},
  profiles = {},
  tempProfiles = {},
  currentRoute = null,
  settings = { ...DEFAULTS };
const $ = (s) => document.querySelector(s);
const view = createPopupView();
function resolveSettings() {
  const profile = profileKey?.startsWith('tab:') ? tempProfiles[profileKey] : profiles[profileKey];
  const override =
    profileKey?.startsWith('tab:') && profile?.route !== currentRoute ? null : profile?.settings;
  return automationSettings(globalSettings, override);
}
function render(status) {
  if (!status) throw Error('Нет ответа контроллера');
  const same = latest?.instanceId === status.instanceId;
  latest = {
    ...status,
    logs: status.logs ? status.logs.slice(-40) : same ? latest?.logs || [] : [],
  };
  if (status?.route) {
    currentRoute = status.route;
    profileKey = sessionKey(currentRoute, tabId);
    settings = resolveSettings();
  }
  view.render(latest, busy, settings);
}
function fail(message) {
  latest = null;
  view.fail(message);
}
async function send(type, extra = {}) {
  if (!tabId) return;
  return chrome.tabs.sendMessage(tabId, { type, ...extra });
}
async function update() {
  if (!initialized || !tabId || busy || updating || document.hidden) return;
  const version = requestVersion;
  updating = true;
  try {
    const status = await send('STATUS', {
      logLimit: 40,
      logRevision: latest?.logRevision,
      logInstanceId: latest?.instanceId,
    });
    if (version === requestVersion && !busy) render(status);
  } catch {
    if (version === requestVersion && !busy)
      fail('Страница обновилась или расширение отключено. Откройте значок расширения снова.');
  } finally {
    updating = false;
  }
}
async function command(type, extra = {}) {
  if (busy) return;
  requestVersion++;
  busy = true;
  if (latest) render(latest);
  try {
    const s = await send(type, extra);
    busy = false;
    render(s);
  } catch {
    busy = false;
    fail('Не удалось связаться со страницей. Откройте расширение снова.');
  }
}
async function init() {
  const stored = await chrome.storage.local.get(['settings', 'chatProfiles']);
  globalSettings = stored.settings || {};
  profiles = stored.chatProfiles || {};
  tempProfiles = (await chrome.storage.session.get('manager')).manager?.tempProfiles || {};
  settings = { ...DEFAULTS, ...globalSettings };
  applyTheme(settings.theme);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https:\/\/chatgpt\.com(?:\/|$)/.test(tab.url)) {
    fail('Откройте обычный чат или чат проекта на chatgpt.com.');
    return;
  }
  tabId = tab.id;
  currentRoute = chatRoute(tab.url);
  profileKey = sessionKey(currentRoute, tabId);
  settings = resolveSettings();
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
    render(await send('STATUS', { logLimit: 40 }));
    initialized = true;
  } catch {
    fail('Не удалось подключиться к странице. Обновите её и откройте расширение снова.');
  }
}
$('#start').addEventListener('click', () =>
  command('START', { settings, expectedRoute: currentRoute }),
);
$('#pause').addEventListener('click', () =>
  command(latest?.mode === 'paused' ? 'RESUME' : 'PAUSE'),
);
$('#stop').addEventListener('click', () => command('STOP'));
$('#clear').addEventListener('click', () => command('CLEAR_LOG'));
$('#log-filter').addEventListener('change', (event) => view.setFilter(event.target.value));
$('#copy-log').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(view.copyText());
    $('#log-notice').textContent = 'Скопировано.';
  } catch {
    $('#log-notice').textContent = 'Не удалось скопировать журнал.';
  }
});
$('#dashboard').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
});
$('#options').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('#edit-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && changes.manager) {
    const next = changes.manager.newValue?.tempProfiles || {};
    const changed =
      profileKey?.startsWith('tab:') &&
      JSON.stringify(tempProfiles[profileKey]) !== JSON.stringify(next[profileKey]);
    tempProfiles = next;
    if (!changed) return;
  } else if (area === 'local' && (changes.settings || changes.chatProfiles)) {
    if (changes.settings) globalSettings = changes.settings.newValue || {};
    if (changes.chatProfiles) profiles = changes.chatProfiles.newValue || {};
  } else return;
  settings = resolveSettings();
  applyTheme(globalSettings.theme || DEFAULTS.theme);
  if (latest) render(latest);
});
init().catch(() => fail('Не удалось прочитать настройки или открыть вкладку.'));
setInterval(update, 1500);
