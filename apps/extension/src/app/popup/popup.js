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
  smartAttempts = {},
  runMode = null,
  reviewAttemptId = null,
  currentRoute = null,
  settings = { ...DEFAULTS };
const $ = (s) => document.querySelector(s);
const view = createPopupView();
function resolveSettings() {
  const profile = profileKey?.startsWith('tab:') ? tempProfiles[profileKey] : profiles[profileKey];
  const override =
    profileKey?.startsWith('tab:') && profile?.route !== currentRoute ? null : profile?.settings;
  return automationSettings(globalSettings, {
    ...override,
    ...(runMode ? { automationMode: runMode } : {}),
  });
}
function render(status) {
  if (!status) throw Error('Нет ответа контроллера');
  const same = latest?.instanceId === status.instanceId;
  latest = {
    ...status,
    logs: status.logs ? status.logs.slice(-40) : same ? latest?.logs || [] : [],
  };
  if (status?.route) {
    if (currentRoute !== status.route) {
      runMode = null;
      $('#review-ack').checked = false;
      $('#review-result').textContent = '';
    }
    currentRoute = status.route;
    profileKey = sessionKey(currentRoute, tabId);
    settings = resolveSettings();
  }
  const record = smartAttempts[profileKey];
  const reserved = record?.state === 'reserved';
  const nextReviewId = reserved ? record.attemptId : null;
  if (nextReviewId !== reviewAttemptId) {
    reviewAttemptId = nextReviewId;
    $('#review-ack').checked = false;
    $('#review-result').textContent = '';
  }
  const review = Boolean(
    latest.mode === 'stopped' &&
    profileKey?.startsWith('chat:') &&
    (reserved || (latest.attemptUncertain && latest.settings?.automationMode === 'smart')),
  );
  const checkpoint = record?.checkpoint;
  const canRestore = Boolean(
    latest.mode === 'stopped' &&
    !review &&
    latest.canRestoreTurn &&
    record?.state === 'confirmed' &&
    validSmartCheckpoint(checkpoint) &&
    checkpoint.route === currentRoute &&
    checkpoint.turnKey === latest.currentTurnKey &&
    (checkpoint.deadlineAt === null || checkpoint.deadlineAt > Date.now()),
  );
  view.render(
    {
      ...latest,
      canRestore,
      smartReview: review,
      attemptUncertain: latest.attemptUncertain || reserved,
    },
    busy,
    settings,
  );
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
  const stored = await chrome.storage.local.get(['settings', 'chatProfiles', 'smartAttempts']);
  globalSettings = stored.settings || {};
  profiles = stored.chatProfiles || {};
  smartAttempts = stored.smartAttempts || {};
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
      files: ['settings.js', 'content.js'],
    });
    render(await send('STATUS', { logLimit: 40 }));
    initialized = true;
  } catch {
    fail('Не удалось подключиться к странице. Обновите её и откройте расширение снова.');
  }
}
$('#run-mode').addEventListener('change', () => {
  if (busy || latest?.mode !== 'stopped') return;
  runMode = $('#run-mode').value;
  settings = resolveSettings();
  render(latest);
});
$('#review-ack').addEventListener('change', () => {
  if (latest) render(latest);
});
$('#review-confirm').addEventListener('click', async () => {
  if (busy || latest?.mode !== 'stopped' || !$('#review-ack').checked) return;
  const route = currentRoute;
  requestVersion++;
  busy = true;
  $('#review-result').textContent = '';
  render(latest);
  try {
    const result = await send('SMART_REVIEW_ATTEMPT', {
      expectedRoute: route,
      acknowledged: true,
      expectedAttemptId: reviewAttemptId,
    });
    if (!result?.ok) throw Error(result?.reason || 'Не удалось проверить отправку.');
    smartAttempts = (await chrome.storage.local.get('smartAttempts')).smartAttempts || {};
    const status = await send('STATUS', { logLimit: 40 });
    $('#review-ack').checked = false;
    busy = false;
    render(status);
  } catch (error) {
    busy = false;
    if (latest) render(latest);
    $('#review-result').textContent = error.message || 'Не удалось проверить отправку.';
  }
});
$('#restore').addEventListener('click', () => {
  const record = smartAttempts[profileKey];
  if (busy || latest?.mode !== 'stopped' || record?.state !== 'confirmed') return;
  command('SMART_RESTORE', { expectedRoute: currentRoute, expectedAttemptId: record.attemptId });
});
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
  } else if (
    area === 'local' &&
    (changes.settings || changes.chatProfiles || changes.smartAttempts)
  ) {
    if (changes.smartAttempts) smartAttempts = changes.smartAttempts.newValue || {};
    if (changes.settings) globalSettings = changes.settings.newValue || {};
    if (changes.chatProfiles) profiles = changes.chatProfiles.newValue || {};
  } else return;
  settings = resolveSettings();
  applyTheme(globalSettings.theme || DEFAULTS.theme);
  if (latest) render(latest);
});
init().catch(() => fail('Не удалось прочитать настройки или открыть вкладку.'));
setInterval(update, 1500);
