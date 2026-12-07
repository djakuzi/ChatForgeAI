---
name: concurrency-management
description: Очередь FIFO, лимиты, leases и отмена параллельных задач.
---

# concurrency-management

Проверить admission в lease-мьютексе, не объединять мьютексы. Пауза удерживает слот; STOP_ALL сначала очищает очередь. Не повторять неоднозначный START.

- `docs/apps/extension/multiChat/rules/concurrencyRule.md`.
- `references/checklist.md`.

Прочитать AGENTS. Выполнить npm run verify и релевантные браузерные проверки.
