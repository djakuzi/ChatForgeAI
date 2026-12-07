# Инструкции для расширения

[Общие правила](../../AGENTS.md) · [Архитектура](../../docs/apps/extension/architecture/index.md)

- `src/app` — интерфейс popup и настроек; он управляет вкладкой через сообщения.
- `src/core` — настройки и цикл автоматизации; контроллер связывает адаптер страницы и платформу.
- `src/integrations/chatgpt` — селекторы, чтение DOM, диагностика и ограничения интерфейса.
- `src/platform/chrome` — взаимодействие с Chrome и блокировки вкладок.
- `assets` — исходная иконка и подготовленные размеры для манифеста.
- `scripts` — сборка и проверки; `dist` генерируется и не коммитится.

Сохраняйте границы ответственности, защиту черновиков и привязку к чату. Выполняйте `npm run verify` в `apps/extension`. Для изменений DOM или отправки отдельно проверяйте работу в новом тестовом чате Chrome.


## Где искать правила

- Интерфейс и дизайн-система: [interface](../../docs/apps/extension/interface/index.md).
- CSS: [cssStyle](../../docs/apps/extension/code/rules/cssStyle.md).
- Команды: [CLI](../../docs/apps/extension/cli/index.md).
- Платформа: [Chrome](../../docs/apps/extension/architecture/sections/platform.md).

## Skills

Плагин `auto-continue-extension`, источник `.ai-core/extension/skills` от корня. Выбор: `ui-ux-design` — Проектирование popup, страницы настроек, сценариев и дизайн-системы.; `visual-review` — Визуальный аудит существующего интерфейса, скриншоты, оценка и доводка.; `visual-asset-design` — Создание и проверка SVG, иконок и графических ресурсов расширения.; `ui-animation` — Функциональные переходы, состояния контролов и reduced motion.; `extension-architecture` — Границы слоёв, зависимости, сборка и декомпозиция расширения.; `automation-architecture` — Состояния, события, таймеры, подтверждение отправки и защита черновика.; `chatgpt-integration` — DOM-адаптер ChatGPT, composer, селекторы и идентичность диалогов.; `chrome-platform` — Chrome Manifest V3, scripting, storage, messaging, service worker и блокировки.; `code-review` — Проверка читаемости, контрактов, ошибок, регрессий и технического долга.. Правила подключения — [skills](../../docs/project/agents/rules/skillRule.md).
