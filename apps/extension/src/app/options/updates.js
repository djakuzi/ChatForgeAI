'use strict';

(() => {
  const button = document.querySelector('#check-updates');
  const status = document.querySelector('#update-status');
  const runtime = chrome.runtime;
  const manifest = runtime?.getManifest?.();
  const installUrl = 'https://djakuzi.github.io/autoChatGpt/install/';
  document.querySelector('#open-install').addEventListener('click', () => {
    if (chrome.tabs?.create) chrome.tabs.create({ url: installUrl });
  });
  if (!manifest) return;
  document.querySelector('#installed-version').textContent = manifest.version;
  // A signed distribution build contains the public key. An unpacked copy of
  // that build still cannot be updated by Chrome; installation mode matters.
  if (!manifest.key || !runtime.requestUpdateCheck) return;
  document.querySelector('#update-channel').textContent = 'GitHub · Stable';
  status.textContent = 'Chrome проверяет обновления автоматически для установленного CRX.';
  button.disabled = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Проверяем через Chrome…';
    try {
      const result = await runtime.requestUpdateCheck();
      if (result.status === 'update_available') {
        status.textContent = 'Обновление найдено. Chrome установит его после завершения работы.';
      } else if (result.status === 'no_update') {
        status.textContent = 'Chrome не обнаружил обновлений для этой установки.';
      } else {
        status.textContent = 'Chrome ограничил частоту проверок. Попробуйте позже.';
      }
    } catch {
      status.textContent =
        'Проверка недоступна. Откройте страницу установки или chrome://extensions.';
    } finally {
      button.disabled = false;
    }
  });
})();
