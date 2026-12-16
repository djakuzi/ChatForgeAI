# Проверки и сборка

Из apps/extension:

```bash
npm ci
npm run verify
npm run visual:check
```

verify выполняет format:check, lint, check:source-graph, build, check, test и check:skills. Форматирование — npm run format. Сборка создаёт dist; check проверяет версии, разрешения, ресурсы и синтаксис. check:skills проверяет манифесты плагинов, marketplace, frontmatter и ссылки на документы. CI дополнительно запускает typecheck:contracts, проверку Vue-шаблонов, runtime-графа, визуальные и браузерные стенды. При изменении DOM нужен тестовый чат Chrome: подменённые данные не подтверждают работу живого сервиса.
