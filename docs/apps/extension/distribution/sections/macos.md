# macOS

На обычном личном Chrome невозможно гарантировать установку CRX напрямую по ссылке. Поддерживаемая установка внешнего расширения требует MDM, MCX или регистрации браузера в Chrome Enterprise Core. Не отключайте Gatekeeper, SIP, защиту Chrome или корпоративные политики.

Для управляемого браузера администратор указывает ExtensionInstallForcelist со значением Extension ID;URL обновления из страницы установки. Затем проверяет chrome://management, chrome://policy и chrome://extensions. Chrome Enterprise Core имеет бесплатный базовый уровень, но требует настройки управления; наличие аккаунта не гарантирует, что браузер уже зарегистрирован. Не устанавливайте непроверенные профили конфигурации.

Без управления используйте ZIP в постоянной папке и ручное обновление файлов. Это бесплатный вариант без Chrome Web Store.

Источники: [политика установки](https://chromeenterprise.google/policies/extension-install-forcelist/), [настройка Mac](https://support.google.com/chrome/a/answer/7517624).
