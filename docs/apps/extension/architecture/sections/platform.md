# Платформа Chrome

Manifest V3 использует activeTab, scripting и storage. Popup инжектирует content.js в текущую вкладку и отправляет команды; content script владеет состоянием запуска. Service worker сериализует запросы LOCK_ACQUIRE, LOCK_MOVE и LOCK_RELEASE, сохраняет lease в chrome.storage.session и освобождает записи закрытых вкладок. Settings хранятся в chrome.storage.local. Закрытие popup не останавливает запуск; перезагрузка страницы завершает его. Не расширять разрешения и не добавлять внешние сервисы без согласования.
