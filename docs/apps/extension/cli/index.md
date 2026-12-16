# Команды расширения

Выполнять из apps/extension после npm ci.

| Команда | Назначение |
| --- | --- |
| npm run build | Production-сборка dist: esbuild для worker/content, Vite для пяти страниц |
| npm run build:module-candidate | Та же модульная сборка в artifacts/module-candidate |
| npm run check | Манифест, ресурсы, синтаксис и бюджет dist |
| npm run check:skills | Метаданные плагинов и ссылки skills |
| npm run lint | ESLint для JavaScript-инструментов и тестов |
| npm run typecheck:contracts | Строгая проверка всех TypeScript-исходников и контрактов |
| npm run check:source-graph | Границы импортов TypeScript и Vue |
| npm run check:module-graph | Покрытие runtime-исходников, направление зависимостей и изоляция entrypoints |
| npm run format | Prettier, запись |
| npm run format:check | Prettier, проверка |
| npm test | Node test runner после build |
| npm run verify | Полный цикл проверок |
| npm run visual:check | Снимки HTML/CSS и performance.json на синтетическом DOM Chromium в artifacts/visual |
| node scripts/size-budget.cjs | Проверка состава и размера dist |
| node scripts/size-budget.cjs путь-к-zip | Дополнительная проверка ZIP |
