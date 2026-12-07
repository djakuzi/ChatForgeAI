# Работа над проектом

[О проекте](./README.md) · [Архитектура](./docs/apps/extension/architecture/index.md) · [Процесс разработки](./docs/project/workflow/index.md)

1. Оформить issue с контекстом, воспроизведением или критериями. Использовать [правила задач](./docs/project/workflow/rules/issueRule.md).
2. Проверить ветку, создать feature/ или bugfix/ от development; прямые изменения main только по задаче владельца.
3. Прочитать AGENTS и релевантные правила. Сохранить защиту черновика и идентичность диалога.
4. Выполнить npm run verify из apps/extension. Для UI и производительности — npm run visual:check; для интеграции — отдельный тестовый чат.
5. Для docs: npm run typecheck и npm run build из apps/documentation.
6. Оформить PR по [правилам](./docs/project/workflow/rules/requestRule.md), описать проверки и ограничения. Обновить CHANGELOG.
7. При релизе синхронизировать версии и создать неизменяемый аннотированный Git-тег по [правилам релизов](./docs/project/workflow/rules/releaseRule.md).

Не коммитить dist, node_modules, приватные данные или секреты. Не добавлять runtime-зависимости, расширенные разрешения и внешние сервисы без согласования.
