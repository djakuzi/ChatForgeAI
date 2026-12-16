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

## Расширение

- [Локальная сборка](../apps/extension/projectSetup/index.md)
- [Архитектура](../apps/extension/architecture/index.md)
- [Код и проверки](../apps/extension/code/index.md)
- [Интерфейс](../apps/extension/interface/index.md)
- [Multi-Chat Manager](./multi-chat/index.md)
- [Orchestrator](../apps/extension/orchestrator/index.md)
- [Тестирование](../apps/extension/testing/index.md)
- [Производительность](../apps/extension/performance/index.md)
- [Команды](../apps/extension/cli/index.md)

## Проект

[Процесс работы](../project/workflow/index.md) · [Агенты и skills](../project/agents/index.md) · [Сайт документации](../apps/documentation/index.md)

Рабочие материалы публикации и исторические аудиты находятся в разделе «Планы и аудиты». Они не заменяют действующие правила и архитектурные контракты.

Пользовательские руководства и правовые документы находятся в разделе «Пользователям».
