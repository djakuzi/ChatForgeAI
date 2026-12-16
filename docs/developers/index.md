---
sidebar_label: Начало разработки
---

# Разработчикам

Техническая документация ChatForge AI. Перед изменениями прочитайте [AGENTS](../../AGENTS.md) и [CONTRIBUTING](../../CONTRIBUTING.md).

## Репозиторий

| Каталог | Назначение |
| --- | --- |
| `apps/extension` | Расширение Chrome, исходники, тесты и сборка. |
| `apps/documentation` | Сайт документации на Docusaurus. |
| `docs` | Канонические руководства, архитектура и правила проекта. |
| `.ai-core` | Канонические локальные плагины и skills агентов. |
| `.agents`, `.claude` | Регистрация и настройки агентских инструментов. |
| `.github` | CI, публикация и шаблоны задач. |
| `branding` | Материалы бренда. |

Расширение использует TypeScript, Vue 3, Pinia, esbuild и Vite. Сайт документации использует Docusaurus и React. Node.js применяется при разработке и сборке, не требуется для установки готового расширения.

## Маршрут изучения расширения

1. [Обзор архитектуры](../apps/extension/architecture/index.md) и [слои](../apps/extension/architecture/sections/layers.md): состав приложения, семь entrypoints и владельцы состояния.
2. [Сквозные сценарии](../apps/extension/architecture/sections/flows.md): движение команд между UI, Worker и Content Script.
3. Прикладные модули: [Automation](../apps/extension/architecture/sections/automation.md), [Multi-Chat Manager](./multi-chat/index.md), [Orchestrator](../apps/extension/orchestrator/index.md).
4. Инфраструктура: [платформа](../apps/extension/architecture/sections/platform.md), [внешние интеграции](../apps/extension/architecture/sections/integrations.md).
5. [Расширение архитектуры](../apps/extension/architecture/sections/extending.md), [код и проверки](../apps/extension/code/index.md).

Для запуска проекта используйте [локальную сборку](../apps/extension/projectSetup/index.md) и [команды](../apps/extension/cli/index.md). При изменениях обращайтесь к [дизайн-системе](../apps/extension/interface/index.md), [тестированию](../apps/extension/testing/index.md) и [производительности](../apps/extension/performance/index.md) по необходимости.

## Проект

[Процесс работы](../project/workflow/index.md) · [Агенты и skills](../project/agents/index.md) · [Сайт документации](../apps/documentation/index.md)

Рабочие материалы публикации и исторические аудиты находятся в разделе «Планы и аудиты». Они не заменяют действующие правила и архитектурные контракты.

Пользовательские руководства и правовые документы находятся в разделе «Пользователям».
