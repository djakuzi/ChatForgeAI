# Linux

После активации подписанного канала откройте [страницу установки](https://djakuzi.github.io/autoChatGpt/install/). Chrome поддерживает self-hosted CRX на Linux; прямой клик зависит от заголовков сервера и политики браузера.

Если вы администрируете собственный компьютер, скачайте linux-policy.json со страницы установки, проверьте ID и URL. Для Google Chrome managed policies обычно находятся в /etc/opt/chrome/policies/managed/; для Chromium путь может отличаться. Добавьте отдельный файл политики, не заменяя имеющиеся ExtensionInstallForcelist и ExtensionSettings. Перезапустите Chrome, откройте chrome://policy, проверьте отсутствие ошибок и установку на chrome://extensions. Политика принудительной установки управляет конкретным расширением; для удаления отмените её, если вы являетесь администратором.

Для обычной распакованной сборки используйте ZIP. Нативного автообновления unpacked нет.

Официальные требования: [Self-host for Linux](https://developer.chrome.com/docs/extensions/how-to/distribute/host-on-linux). Реальную установку проверять в отдельном профиле.
