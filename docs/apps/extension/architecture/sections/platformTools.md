# Контракты Platform Tools

Core предоставляет публичные фабрики через index.ts каждого Tool. Адаптеры сохраняют аргументы, результаты и ошибки платформы, не добавляют скрытых повторов, fallback или прикладных решений. Проверка маршрута, отправителя, ревизии согласия и разрешений принадлежит App.

| Фабрика | Публичные операции | Особый контракт |
| --- | --- | --- |
| ToolMessaging.create(chrome) | sendRuntime, sendTab | Не меняет frameId, не нормализует ошибки |
| ToolTabs.create(chrome) | get, query, create, update, onCreated/onRemoved/onUpdated | Не открывает вкладку самостоятельно; проверки route, discarded, loading в App |
| ToolScripting.create(chrome) | executeScript(details) | Не выбирает скрипт, вкладку или момент инъекции |
| ToolPermissions.create(chrome) | contains, request, onAdded/onRemoved | request передаётся Chrome синхронно, до await, без добавления origin |
| ToolAlarms.create(chrome) | scheduleOnce(name, when), clear(name), onAlarm | Только одноразовый alarm, без periodInMinutes |
| ToolClipboard.create(navigator) | writeText(text) | Запись по пользовательскому действию, без чтения или fallback |
| ToolStorage.createSessionRecord(key) | Чтение и запись одного ключа | Только Storage Session, без local и Vault |
| ToolLocking.createSerialExecutor() | Последовательное выполнение | Независимый исполнитель на вызов; ошибка не блокирует следующую операцию |

Подписки на события вкладок, разрешений и alarms возвращают функцию отписки. Clipboard входит только в bundles Popup и Orchestrator; при отказе UI показывает ошибку и позволяет выделить текст вручную. Storage Tool используется только в Worker, отдельный экземпляр на запись lease и менеджера.

## Прикладные владельцы

- Chat runtime: injectChatContent подключает один автономный content.js для Popup, Manager и Orchestrator. Условия инъекции и повторного подключения остаются в App.
- Dashboard: запрос optional host permission по пользовательскому клику при действующем согласии. Manager и Orchestrator проверяют разрешённый scope, домен обрабатывает отзыв.
- Manager: одноразовый alarm multi-chat-queue с минимальной задержкой 30 секунд, локальный таймер и сериализация pump. [Планировщик](../../multiChat/sections/scheduler.md).

## Сериализация

Worker сериализует LOCK_ACQUIRE, LOCK_MOVE и LOCK_RELEASE, проверяет лимит при выдаче lease и освобождает записи закрытых вкладок. Lease и Manager используют независимые исполнители: RPC контроллеру не удерживает lease-мьютекс. Serial Executor работает в памяти одного контекста, а не как межконтекстный Web Lock.

[Обзор платформы](./platform.md) · [Конкурентный доступ](../../multiChat/rules/concurrencyRule.md).
