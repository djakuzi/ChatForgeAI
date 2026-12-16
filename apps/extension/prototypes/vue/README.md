# Vue / Vanilla browser references

Тестовая инфраструктура сравнения пяти production Vue-страниц с Vanilla-эталонами. Это не второй production UI. Исходные модули находятся в src/app/view, а эталоны — в tests/browser и этом каталоге.

Из apps/extension:

```bash
npm ci
npm run build
node prototypes/vue/reference-build.cjs privacy
node prototypes/vue/reference-build.cjs options
node prototypes/vue/reference-build.cjs popup
node prototypes/vue/reference-build.cjs dashboard
node prototypes/vue/reference-build.cjs orchestrator
```

Общий сборщик копирует проверенный dist, заменяет только JS и HTML выбранной страницы в отдельном Vanilla-пакете и проверяет неизменность всех остальных файлов, манифеста и production dist. Отчёты и пакеты создаются в artifacts; Popup сохраняет результаты ранее выполненного parity. Workflow Extension / Vue Privacy Probe запускает сравнения геометрии, RPC, защищённого runtime и проверку Vue SFC. Допуски и сценарии не меняются при очистке сборщика.

Не публиковать эталонные пакеты. Исторические результаты и ход миграции: [архив](../../../../docs/project/plans/extension-architecture-migration.md).
