# Команды расширения

Выполнять из apps/extension после npm ci.

| Команда | Назначение |
| --- | --- |
| npm run build | Production-сборка dist через esbuild, семь автономных точек входа |
| npm run build:module-candidate | Та же модульная сборка в artifacts/module-candidate |
| node scripts/build-classic.cjs | Временная classic-сборка в artifacts/classic-baseline, не для установки |
| npm run check | Манифест, ресурсы, синтаксис и бюджет dist |
| npm run check:skills | Метаданные плагинов и ссылки skills |
| npm run lint | ESLint |
| npm run format | Prettier, запись |
| npm run format:check | Prettier, проверка |
| npm test | Node test runner после build |
| npm run verify | Полный цикл проверок |
| npm run visual:check | Снимки HTML/CSS и performance.json на синтетическом DOM Chromium в artifacts/visual |

| node scripts/size-budget.cjs | Проверка состава и размера dist |
| node scripts/size-budget.cjs путь-к-zip | Дополнительная проверка ZIP |
