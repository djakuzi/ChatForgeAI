---
name: agent-orchestration
description: Графы выполнения, протокол результатов, контрольные точки и постоянное состояние команд агентов.
---

# agent-orchestration

1. Определи владельца состояния, допустимые переходы и ограничения.
2. Не смешивай логическую роль и сессию чата. Сохраняй ранние передачи и контрольные точки.
3. Проверяй идентификаторы результата, одобрение конкретной ревизии и границы транспорта.
4. Не принимай отчёт агента за независимое доказательство внешнего действия.
5. Проверь очередь, восстановление, конкуренцию, лимиты и совместимость Multi-Chat Manager.

- `docs/apps/extension/orchestrator/index.md`.
- `docs/apps/extension/orchestrator/sections/protocol.md`.
- `docs/apps/extension/orchestrator/sections/persistence.md`.
- `docs/apps/extension/orchestrator/rules/executionRule.md`.
- `references/checklist.md`.

Прочитать AGENTS. Выполнить npm run verify и проверки установленного расширения. Не объявлять ручной транспорт автономным.
