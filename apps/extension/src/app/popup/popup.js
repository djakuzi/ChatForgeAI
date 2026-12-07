'use strict';
let tabId,
  busy = false,
  latest = null,
  settings = { ...DEFAULTS };
const $ = (s) => document.querySelector(s);
const view = createPopupView();
function render(status) {
  latest = status;
  view.render(status, busy, settings);
}
const fail = view.fail;
async function send(type, extra = {}) {
  if (!tabId) return;
  return chrome.tabs.sendMessage(tabId, { type, ...extra });
}
async function update() {
  if (!tabId || busy) return;
  try {
    render(await send('STATUS'));
  } catch {
    fail('Страница обновилась или расширение отключено. Откройте значок расширения снова.');
  }
}
async function command(type, extra = {}) {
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
  settings = { ...DEFAULTS, ...(await chrome.storage.local.get('settings')).settings };
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https:\/\/chatgpt\.com(?:\/|$)/.test(tab.url)) {
    fail('Откройте обычный чат или чат проекта на chatgpt.com.');
    return;
  }
  tabId = tab.id;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [
        chrome.runtime.getManifest().background.service_worker.startsWith('apps/extension/dist/')
          ? 'apps/extension/dist/content.js'
          : 'content.js',
      ],
    });
    render(await send('STATUS'));
  } catch {
    fail('Не удалось подключиться к странице. Обновите её и откройте расширение снова.');
  }
}
$('#start').addEventListener('click', () => command('START', { settings }));
$('#pause').addEventListener('click', () =>
  command(latest?.mode === 'paused' ? 'RESUME' : 'PAUSE'),
);
$('#stop').addEventListener('click', () => command('STOP'));
$('#clear').addEventListener('click', () => command('CLEAR_LOG'));
$('#options').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('#edit-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
init().catch(() => fail('Не удалось прочитать настройки или открыть вкладку.'));
setInterval(update, 1000);
