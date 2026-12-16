# Инструкции для расширения

[Общие правила](../../AGENTS.md) · [Архитектура](../../docs/apps/extension/architecture/index.md)

## Слои

- `src/entrypoints` — семь точек входа сборщика, только делегирование композиции App.
- `src/app` — пять Vue-страниц, предметные контроллеры и общие стили. App не импортирует entrypoints.
- `src/app/view` — Privacy, Options, Popup, Dashboard и Orchestrator: композиция, Vue UI и page-local состояние.
- `src/app/shared` — общий admission page gate, тема и уведомления, токены, база и контролы; стили конкретных страниц хранятся рядом с ними.
- `src/app/domain` — предметные модели, правила автоматизации и runtime-контроллеры.
- `src/core` — инфраструктура и переиспользуемые инструменты, без зависимости от App, Vue и Pinia.
- Страница не импортирует другую страницу; domain, setup и shared не импортируют page-local модули. Переиспользуемая UI-логика принадлежит shared. Эти границы проверяются также для type-only импортов в TypeScript и Vue.
- `src/core/integrations/chatgpt` — DOM, composer, события и диагностика.
- `src/core/integrations/github` — техническая интеграция с GitHub.
- `src/core/platform/tool` — переиспользуемые инфраструктурные инструменты без предметной логики; публичные фабрики и типы экспортируются через index.ts каждого Tool. Внешние потребители Tools и интеграций используют только их публичный API; внутренние файлы доступны внутри собственного модуля.
- `src/app/domain/sessions/runtime` — lease, RPC и менеджер сессий; отдельные очереди.
- `src/app/domain/privacy/runtime` — остановка и сброс runtime после отзыва согласия.
- `src/core/platform/storage/vault` — защищённое хранилище, криптография и ключи; только доверенный контекст.
- `src/app/domain` — специализированные репозитории и API настроек, сессий и Smart Task.
- `src/app/domain/orchestrator` — модели, API, репозитории и миграции Orchestrator.
- `src/app/domain/privacy` — admission, consent, lifecycle и RPC.
- `src/app/setup/worker` — композиция зависимостей доверенного worker.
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
- [Multi-Chat Manager](../../docs/apps/extension/multiChat/index.md)
- [AI Orchestrator](../../docs/apps/extension/orchestrator/index.md) — экспериментальный модуль.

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
- `multi-chat-architecture` — контракты контроллеров и менеджера.
- `session-management` — состояние, хранение и восстановление.
- `concurrency-management` — lease, лимит и очередь.
- `dashboard-design` — доступный Dashboard, статусы и групповые действия.
- `agent-orchestration` — протокол, граф, хранение и границы транспорта.

[Правила подключения](../../docs/project/agents/rules/skillRule.md).

## Проверка

Выполнить `npm run typecheck:contracts` и `npm run verify`. Все TypeScript-исходники в src и Vue SFC в app/view автоматически входят в соответствующие проверки; не добавлять ручные списки production-файлов. Для UI — визуальный стенд и сравнение состояний. Для DOM и отправки — отдельный тестовый чат Chrome. Явно указать, какие проверки фактически выполнены.

При изменении менеджера сохранять независимый lease-мьютекс, проверять route перед START, не переигрывать неоднозначный запуск, не возвращать состояние из устаревшего отчёта. Не переносить содержимое ответов в менеджер. Новые host permissions только опционально на chatgpt.com; alarms используется только для одноразового запуска очереди.

Не добавлять корневой manifest. dist содержит только runtime-файлы из allowlist; визуальные артефакты — artifacts/visual. Обязательны [бюджет сборки](../../docs/apps/extension/performance/sections/bundleSize.md), [правила компонентов](../../docs/apps/extension/interface/rules/componentRule.md) и [layout popup](../../docs/apps/extension/interface/rules/popupLayoutRule.md).
