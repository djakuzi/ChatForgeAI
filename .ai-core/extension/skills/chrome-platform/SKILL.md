---
name: chrome-platform
description: Chrome Manifest V3, scripting, storage, messaging, service worker и блокировки.
---

# chrome-platform

1. Определи контекст выполнения (popup, content, worker, options).
2. Сохрани минимальные разрешения и проверяй получателя сообщений.
3. Проверь конкурентные запросы и перезапуск worker/вкладки; не освобождай чужую блокировку.
4. Проверь оба манифеста, сборку и тесты блокировок.

## Опора на проект

- Корневой `AGENTS.md` и `apps/extension/AGENTS.md`.
- `docs/apps/extension/architecture/sections/platform.md`.
- `references/checklist.md`.

Правила проекта не дублировать. Общаться по-русски; не заявлять о проверках, которых не было.
