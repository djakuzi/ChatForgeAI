# Проверка результата

Проверить extension verify, visual/performance, docs typecheck/build; новый тег должен разыменовываться в релизный commit main. Если тег уже существует на другом SHA — остановиться, не force push. GitHub Release не заменяет Git tag.

При изменении кода выполнить npm run verify; при UI и производительности — npm run visual:check. Указывать окружение, версию, SHA и ограничения.
