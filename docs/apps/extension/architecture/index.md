# Архитектура расширения

ChatForge AI — расширение Chrome Manifest V3. Оно управляет продолжением диалогов, координирует несколько вкладок и связывает этапы проекта в AI Orchestrator (Beta).

## Карта системы

```text
Entrypoints
    │
    ▼
App
 ├─ setup   — композиция Worker и Content
 ├─ view    — пять интерфейсов Vue / Pinia
 ├─ shared  — общие UI-механизмы
 └─ domain  — прикладная логика
    │
    ▼
Core
 ├─ integrations/chatgpt → DOM ChatGPT
 ├─ integrations/github  → публичный GitHub API
 ├─ platform/tool        → Chrome API / clipboard / locks
 └─ platform/storage     → Vault / IndexedDB
```

Стрелки показывают направление зависимости между слоями, не единый процесс выполнения. Worker, Content Script и страницы имеют собственные экземпляры состояния; связь между ними — через сообщения и доверенные порты.

Automation управляет отдельным запуском, Sessions — координацией запусков, Orchestrator — этапами проекта. Chat, Settings, Profile и Privacy предоставляют прикладные контракты этим сценариям. Core не определяет, когда продолжать диалог или принимать результат.

## Как читать архитектуру

| Вопрос | Раздел |
| --- | --- |
| Из чего состоит код и кто владеет состоянием? | [Слои и состав приложения](./sections/layers.md) |
| Как проходит команда через контексты? | [Сквозные сценарии](./sections/flows.md) |
| Как работает отдельный запуск? | [Цикл автоматизации](./sections/automation.md) |
| Как координируются вкладки? | [Multi-Chat Manager](../multiChat/sections/architecture.md) |
| Как координируются задачи проекта? | [AI Orchestrator](../orchestrator/index.md) |
| Как устроены браузерные границы и данные? | [Платформа Chrome](./sections/platform.md), [интеграции](./sections/integrations.md) |
| Куда добавлять новую логику? | [Расширение архитектуры](./sections/extending.md) |

Подробные контракты доступны из соответствующих обзоров. Для первого знакомства достаточно карты, слоёв и сквозных сценариев.
