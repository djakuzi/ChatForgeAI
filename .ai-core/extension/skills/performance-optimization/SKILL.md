---
name: performance-optimization
description: Оптимизация CPU, DOM, памяти и жизненного цикла расширения.
---

# performance-optimization

Снять baseline; определить hot path и ресурс; уменьшить повторную работу; сохранить защитные проверки; сравнить одинаковые нагрузки. Не использовать размер JS как показатель RAM.

## Источник правил

- Корневой AGENTS.md и apps/extension/AGENTS.md.
- `docs/apps/extension/performance/index.md`.
- `references/checklist.md`.

Не заявлять об успешной проверке, которой не было.

Отделяй дисковый размер от CPU и RAM. Соблюдай allowlist dist, 500 КиБ распакованных файлов и 100 КиБ ZIP; артефакты вне dist. Измеряй POPUP_PROFILE, MANAGER_PROFILE и performance.json. Не передавай неизменившиеся журналы и не записывай повторно одинаковые отчёты. См. `docs/apps/extension/performance/rules/performanceBudgetRule.md`.
