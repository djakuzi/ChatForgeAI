# Архитектурная проверка

| Слой | Владелец ответственности |
| --- | --- |
| app | Popup, options, UI rendering, Chrome messaging из UI |
| app/domain/settings | Валидация, значения по умолчанию, совпадение стоп-слова |
| app/domain/automation | Состояние запуска, планирование, policy, идентичность хода |
| core/integrations/chatgpt | Селекторы, чтение DOM, composer, observer |
| core/platform | технические Tools и Vault, без предметных сценариев |
| app/domain/sessions/runtime | lease, manager и очереди |
| app/domain/privacy | consent, admission, lifecycle |
| app/setup/worker | композиция worker |

Не переносить правила автоматизации в popup и не добавлять второй механизм отправки. Проверить явные импорты, композицию worker/content, полный esbuild metafile, границы Core/App и изоляцию Vault/DOM. Не возвращать classic-глобалы в ESLint. Переиспользовать модуль только при реальной отдельной ответственности; сохранять строгие TypeScript-контракты; не вводить фреймворк без отдельного обоснования и проверки. Сборка не использует удалённый код. Перед изменениями контракта сообщений проверить обе стороны, тесты и документы.
