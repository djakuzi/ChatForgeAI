# Инструкции для расширения

[Общие правила](../../AGENTS.md) · [Архитектура](../../docs/apps/extension/architecture/index.md)

## Слои

- `src/app` — popup, настройки и общие стили.
- `src/core` — настройки и цикл автоматизации.
- `src/integrations/chatgpt` — DOM, composer, события и диагностика.
- `src/platform/chrome` — Chrome API и межвкладочные блокировки.
- `assets` — иконки и исходные ресурсы.
- `scripts`, `tests` — сборка, проверки и тестирование.

Команды выполняются из `apps/extension`. Не редактировать `dist` вручную. Сохранять защиту черновика, привязку к чату и минимальные разрешения Chrome.

## Документация

- [Архитектура](../../docs/apps/extension/architecture/index.md)
- [Интерфейс](../../docs/apps/extension/interface/index.md)
- [Код и проверки](../../docs/apps/extension/code/index.md)
- [Команды](../../docs/apps/extension/cli/index.md)
- [Тестирование](../../docs/apps/extension/testing/index.md)
- [Производительность](../../docs/apps/extension/performance/index.md)
- [Распространение](../../docs/apps/extension/distribution/index.md)

## Skills

Плагин `auto-continue-extension`, источник `.ai-core/extension/skills` от корня.

- `ui-ux-design` — проектирование интерфейса.
- `visual-review` — визуальный аудит и доводка.
- `visual-asset-design` — иконки и SVG.
- `ui-animation` — переходы и обратная связь.
- `extension-architecture` — границы слоёв.
- `automation-architecture` — цикл автоматизации.
- `chatgpt-integration` — DOM и composer.
- `chrome-platform` — Manifest V3 и Chrome API.
- `code-review` — качество кода и регрессии.
- `performance-optimization` — профиль CPU, heap и DOM.
- `design-system` — темы, токены и контролы.
- `accessibility` — клавиатура и контраст.
- `release-management` — версии, CI и теги.
- `documentation` — правила и технические документы.
- `extension-distribution` — CRX, подпись, обновления и публикация.

[Правила подключения](../../docs/project/agents/rules/skillRule.md).

## Проверка

Выполнить `npm run verify`. Для UI — визуальный стенд и сравнение состояний. Для DOM и отправки — отдельный тестовый чат Chrome. Явно указать, какие проверки фактически выполнены.
