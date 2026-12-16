# Локальная установка

Нужны Google Chrome и Node.js 22.13 или новее. Из корня репозитория:

```bash
cd apps/extension
npm ci
npm run verify
```

Откройте `chrome://extensions`, включите режим разработчика, нажмите «Загрузить распакованное расширение» и выберите `apps/extension/dist`. Закрепите значок в меню расширений, откройте `chatgpt.com` и нажмите на него.

Для сборки без запуска тестов используйте `npm run build`. Папка `dist` генерируется локально и в Git не хранится.


Не выбирайте корень репозитория: node_modules, .git, документация и тесты не нужны браузеру. В готовом ZIP находится только runtime-пакет. Состав и размер пакета проверяются по [бюджетам](../../performance/rules/performanceBudgetRule.md). Визуальные артефакты находятся в apps/extension/artifacts/visual, а не в dist.
