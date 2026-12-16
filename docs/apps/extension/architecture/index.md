# Архитектура расширения

Расширение состоит из прикладного слоя App, инфраструктуры Core и независимых браузерных точек входа. Типизированные контракты связывают worker, content script и страницы.

- [Слои и состав приложения](./sections/layers.md) — каталоги, ответственность и зависимости.
- [Цикл автоматизации](./sections/automation.md) — жизненный цикл, ответственность и инварианты. [Smart Task](./sections/smartTask.md) · [Отправка и восстановление](./sections/automationRecovery.md).
- [Внешние интеграции](./sections/integrations.md) — границы внешних интеграций.
- [Платформа Chrome](./sections/platform.md) — контексты, инструменты и границы доступа. [Tools](./sections/platformTools.md) · [Согласие](./sections/privacyAdmission.md) · [Репозитории](./sections/protectedStorage.md).
- [Multi-Chat Manager](../multiChat/sections/architecture.md) — сессии, очередь и маршруты.
- [AI Orchestrator](../orchestrator/index.md) — проекты, задачи и протокол.
