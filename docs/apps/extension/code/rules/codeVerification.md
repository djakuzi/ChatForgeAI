# Проверки и сборка

Из apps/extension:

```bash
npm ci
npm run typecheck:contracts
npm run verify
```

verify выполняет format:check, lint, check:source-graph, build, check, test и check:skills. Сборка формирует семь автономных runtime-entrypoints. Проверки графов контролируют границы импортов, полноту runtime и изоляцию доверенных контекстов. check проверяет манифест, ресурсы, синтаксис и бюджет пакета; check:skills — метаданные и ссылки skills.

При изменениях UI выполнить npm run visual:check и сравнить кадры. При изменении DOM и отправки проверить отдельный тестовый чат Chrome. Подменённые данные не подтверждают работу живого сервиса.

Полный список команд — в [CLI](../../cli/index.md), сценарии — в [тестировании](../../testing/index.md).
