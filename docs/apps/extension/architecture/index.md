# Архитектура расширения

Расширение состоит из прикладного слоя App, инфраструктуры Core и независимых браузерных точек входа. Типизированные контракты связывают worker, content script и страницы.

- [Слои и состав приложения](./sections/layers.md) — каталоги, ответственность и зависимости.
- [Цикл автоматизации](./sections/automation.md) — состояние запуска, продолжение и защита отправки.
- [ChatGPT и Chrome](./sections/integrations.md) — границы внешних интеграций.
- [Платформа Chrome](./sections/platform.md) — инфраструктура, хранение и допуск.
- [Multi-Chat Manager](../multiChat/sections/architecture.md) — сессии, очередь и маршруты.
- [AI Orchestrator](../orchestrator/index.md) — проекты, задачи и протокол.
