# Архитектура расширения

Расширение состоит из прикладного слоя App, инфраструктуры Core и независимых браузерных точек входа. Типизированные контракты связывают worker, content script и страницы.

- [Слои и состав приложения](./sections/layers.md) — каталоги, ответственность и зависимости.
- [Цикл автоматизации](./sections/automation.md) — жизненный цикл и ответственность модулей.
  - [Smart Task](./sections/smartTask.md) — протокол и параметры.
  - [Защита отправки и восстановление](./sections/automationRecovery.md) — журнал, дедлайн и контрольные точки.
- [ChatGPT и Chrome](./sections/integrations.md) — границы внешних интеграций.
- [Платформа Chrome](./sections/platform.md) — контексты и инфраструктура.
  - [Platform Tools и репозитории](./sections/platformStorage.md) — технические контракты хранения.
  - [Допуск и отзыв согласия](./sections/privacyAdmission.md) — ревизии и остановка.
- [Multi-Chat Manager](../multiChat/sections/architecture.md) — сессии, очередь и маршруты.
- [AI Orchestrator](../orchestrator/index.md) — проекты, задачи и протокол.
