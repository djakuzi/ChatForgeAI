# Сквозные сценарии

Схемы показывают движение команды между слоями и контекстами. Они не заменяют детальные контракты допуска, конкуренции и подтверждения.

## Запуск из Popup

```text
Popup / View
  → Worker: чтение настроек и профиля после допуска
  → Popup: снимок параметров (включая временные overrides)
  → Chat runtime: подключение Content Script при необходимости
  → Content / Controller: START
  → Worker / Lease API: LOCK_ACQUIRE
  → Controller: повторная проверка контекста
  → Core ChatGPT: наблюдение ответа
  → App Automation: решение
  → Core ChatGPT: composer / Send после допуска
  → Controller: подтверждение и снимок состояния
```

Worker координирует доступ, но не нажимает Send вместо Content Script. Popup читает статус и журнал по запросу; закрытие страницы не завершает активный запуск. Smart Task для постоянного chat ID добавляет reserve/confirm через защищённый журнал. Пустой чат требует первого ручного сообщения.

[Цикл автоматизации](./automation.md) · [Защищённая отправка](./automationRecovery.md).

## Запуск из Dashboard

```text
Dashboard → MANAGER/START
  → Manager: проверка вкладок, профиль, снимок настроек
  → Session Repository: очередь
  → Queue Execution: pump при допустимом кандидате
  → Session Repository: сохранить удаление элемента
  → Chat runtime: маршрут / подключение / маршрут
  → Controller: START с expectedRoute
  → Lease API: атомарный предел
  → Manager: SESSION_REPORT / результат команды
  → Dashboard: актуальная проекция
```

Queue Scheduler владеет таймерами, Manager — очередью, Controller — активным запуском. Очереди сериализации Manager и Lease независимы. Неоднозначный START не переигрывается; старые ревизии согласия и отчёты не применяются.

[Архитектура менеджера](../../multiChat/sections/architecture.md) · [Планировщик](../../multiChat/sections/scheduler.md).

## Передача этапа Orchestrator

```text
Orchestrator View
  → Worker / ORCHESTRATOR_DATA: текущая задача
  → Domain: промпт из снимка конфигурации и артефактов
  → Ручной транспорт либо claimAutoTurn + доверенный порт
  → Content / Controller: разрешённый обмен через Core ChatGPT
  → View: результат JSON
  → Worker / Repository: accept
  → Domain: проверка step / role / status / revision
  → Repository: атомарное сохранение перехода и артефакта
```

В ручном режиме пользователь сам переносит промпт и результат, Content Script не обязан участвовать. Автоматический режим Beta требует явного запуска, открытой страницы и разрешённости автоматизации сервиса; claim сохраняется до отправки. Проверка GitHub/CI при необходимости выполняется вне транзакции с повторной сверкой состояния перед записью. RELEASED не завершает задачу без свидетельства. Ротация и запуск следующей автоматической цепочки остаются явными действиями.

[Модель и протокол](../../orchestrator/sections/protocol.md) · [Транспорт](../../orchestrator/sections/interface.md) · [Проверка релизов](../../orchestrator/sections/releaseVerification.md).

## Отзыв согласия

```text
Privacy UI → Worker / Lifecycle
  → Записать барьер и закрыть admission
  → Manager: остановить приём и очередь
  → Content: остановить runtime / завершить safety cleanup
  → Orchestrator: закрыть доступ и дождаться операций
  → Подтвердить остановку и reset
  → Снять барьер при denied
```

Старые UI и Content Script теряют допуск; новое согласие не возобновляет их автоматически. При неподтверждённой остановке барьер сохраняется; уже отправленный сервису запрос нельзя отменить. Условия ошибок и восстановления определяет [жизненный цикл согласия](./privacyAdmission.md).
