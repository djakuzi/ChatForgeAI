# Слои и состав приложения

Исходный код находится в `apps/extension/src`.

| Область | Ответственность |
| --- | --- |
| `entrypoints` | семь независимых точек входа сборщика, каждая делегирует одному App composition root; App и Core не импортируют entrypoints |
| `app/view/popup` | Vue UI активной вкладки, модели представления, native editor adapter, команды, проверки и журнал |
| `app/view/options` | Vue UI общих настроек, presenter, native form adapter и сохранение по ревизии |
| `app/view/dashboard` | Dashboard controller с обязательным card view (Vue production, Vanilla только в тестовом адаптере), чистые модели карточек, групповых действий, метрик, истории, сохранённых профилей и редактора настроек; RPC и выбор вкладок остаются в контроллере; `ui/` — production Vue/Pinia карточки, метрики и групповые действия |
| `app/view/orchestrator` | Vue-компоненты списка, деталей, редактора и артефактов; модели представления, native form adapters и контроллер Orchestrator |
| `app/view/privacy` | Vue UI согласия, presenter и Pinia store; решения и защищённые данные остаются у worker |
| `app/shared/page-gate.ts` | общий admission gate, защищённые запросы и необратимая остановка страницы при отзыве согласия |
| `app/shared/styles` | общие токены, база и контролы; CSS каждой страницы расположен в её каталоге `app/view` |
| `app/domain/settings` | значения по умолчанию, валидация и проверка последней строки |
| `app/domain/automation` | состояние запуска, правила продолжения и координация отправки |
| `app/domain/automation/runtime/log.ts`, `reporter.ts` | ограниченный диагностический журнал, инкрементальная выдача и дедупликация SESSION_REPORT |
| `app/domain/automation/runtime/timers.ts` | независимые таймеры абсолютного дедлайна и следующего наблюдения; контроллер определяет режим и действия |
| `app/domain/automation/runtime/effect-admission.ts` | жизненный цикл ожидающего допуска Send/Retry; контроллер проверяет актуальность и повторно инспектирует DOM |
| `app/domain/automation/runtime/smart-journal.ts` | транспорт Smart Task RPC, канонический маршрут, идентификатор и аннулирование контрольной точки; не владеет переходами запуска |
| `app/domain/automation/runtime/smart-attempt.ts` | резервирование, подтверждение и формирование checkpoint; проверка актуальности ответа без самостоятельной отправки |
| `app/domain/automation/runtime/technical-recovery.ts` | состояние, бюджет и расписание технического восстановления; проверка контекста и допуск Retry через внедрённые зависимости |
| `app/domain/automation/runtime/smart-continuation.ts` | чтение статуса, план продолжения и ожидание, подготовка промпта; чистая модель решений и commit состояния отделены |
| `app/domain/automation/runtime/submission.ts` | активная попытка, composer, проверка перед отправкой, допуск и подтверждение; общие переходы и счётчик у контроллера |
| `app/domain/automation/runtime/navigation.ts` | проверка перехода нового чата, состояние переноса lease и обработка устаревшего ответа; общий route и turn state у контроллера |
| `app/domain/automation/runtime/manual-interaction.ts` | обработка ручной отправки, остановки, Retry, редактирования и перехода по ссылке; подписки остаются у Observer |
| `app/domain/automation/runtime/generation-lifecycle.ts` | состояние генерации, pending, manual; стабилизация ответа, запуск Classic или Smart continuation |
| `app/domain/automation/runtime/run-lifecycle.ts` | явное состояние запуска и переходы begin/stop/pause/resume/hold; получение lease, восстановление и освобождение ресурсов |
| `app/domain/automation/runtime/orchestrator-bridge.ts` | подготовка черновика и одноразовый обмен через порт, проверки допуска, отправка и подтверждение ответа |
| `app/domain/automation/runtime/controller-commands.ts` | маршрутизация входящих RPC, проверки источника, согласия и маршрута; ручная проверка Smart Task с общим lease |
| `app/domain/automation/runtime/controller-status.ts` | worker snapshot и публичный status, диагностика, Smart Waiting/Recovery, неопределённость отправки и восстановление |
| `app/domain/sessions` | модели сессий, маршрутов и очереди |
| `app/domain/orchestrator` | модели проектов, задач и графов |
| `core/integrations/chatgpt` | селекторы, чтение DOM, контекст чата, подписки и предварительная диагностика; `type.ts` описывает Adapter, Composer и Observer |
| `core/integrations/github/client.ts`, `index.ts` | GET-клиент публичного GitHub API, фиксированный origin и закрытый набор endpoints |
| `app/domain/orchestrator/api/github-verification.ts` | проверка SemVer, релизного плана, утверждённой ревизии и CI evidence |
| `core/platform/tool/locking/index.ts` | независимые последовательные исполнители, явные TS exports |
| `core/platform/tool/storage/index.ts` | типизированный доступ к одной записи сессионного хранилища через адаптер; без доступа к Vault |
| `core/platform/tool/messaging/index.ts` | типизированный транспорт worker, вкладок и UI; без знания RPC и допуска, совместимый с повторной инъекцией |
| `core/platform/tool/tabs/index.ts` | типизированный транспорт вкладок и подписки на события; без правил маршрутизации |
| `core/platform/tool/scripting/index.ts` | типизированное выполнение скриптов через платформенный адаптер |
| `app/domain/chat/runtime` | поиск вкладок ChatGPT, проверка маршрута, подключение content script и команды контроллеру; без самостоятельного запуска |
| `core/platform/tool/permissions/index.ts` | типизированная проверка, запрос и события разрешений; без выбора origin и автоматического запроса |
| `core/platform/tool/alarms/index.ts` | одноразовые фоновые события, отмена и подписка через платформенный адаптер |
| `core/platform/tool/clipboard/index.ts` | запись текста через Web Clipboard API; без чтения и автоматического копирования |
| `app/domain/sessions/api/manager-commands.ts` | диспетчеризация MANAGER, refresh, управление запуском и чтение журнала; допуск по ревизии |
| `app/domain/sessions/runtime` | композиция manager, lease, queue-scheduler, queue-execution и lifecycle; сериализация общая для manager, независимая от lease |
| `app/domain/automation/smart/journal-rpc.ts` | типизированный журнал попыток и checkpoint RPC под общей lease-сериализацией, ограниченная проекция для Popup |
| `app/domain/privacy/runtime` | типизированная остановка, подтверждение и сброс runtime при отзыве согласия |
| `core/platform/storage/vault` | TypeScript реализации криптографии, ключей и защищённого хранилища; публичный `index.ts`, injected ports, транзакции и batch CAS с обязательной авторизацией |
| `app/domain/settings/repository`, `api` | типизированные миграция, CAS и worker API доступа к настройкам |
| `app/domain/profile/service.ts` | индивидуальные настройки, пресеты, перенос временных профилей, разрешение настроек запуска |
| `app/domain/sessions/repository` | защищённые коллекции менеджера и сессионный snapshot с ревизией |
| `app/domain/sessions/service.ts` | обработка отчётов контроллеров, обновление состояния, ограниченная история запусков |
| `app/domain/automation/smart/repository` | защищённый журнал попыток, типизированный CAS и migration; checkpoint остаётся unknown до проверки worker |
| `app/domain/orchestrator/api`, `repository`, `migration` | доступ, хранение и миграции Orchestrator |
| `app/domain/privacy/api`, `repository`, `runtime` | типизированные согласие, допуск, lifecycle, recovery marker и RPC |
| `app/setup/worker` | типизированная композиция зависимостей и регистрация доверенного worker |

Контроллер координирует отправку; `observer.ts` в интеграции ChatGPT владеет подписками и MutationObserver. Чистая функция в `policy.ts` определяет завершение по стоп-слову или лимиту; `readFinalResponse` в адаптере собирает видимые финальные части ответа. Адаптер читает контекст и признаки интерфейса, модуль composer управляет вставкой и безопасной очисткой поля, а turn сравнивает идентичность ходов. Контроллер пока использует браузерные события и отдельные DOM-операции; это не независимый от браузера движок. Правила настроек не обращаются к DOM и проверяются отдельно.

`npm run build` формирует семь автономных runtime-entrypoints: два TypeScript-entrypoints (worker и content) через esbuild и пять Vue UI-entrypoints (Privacy, Options, Popup, Dashboard и Orchestrator) через Vite и копирует ресурсы и манифест. Metafile проверяет полноту графа, отсутствие внешних runtime-зависимостей, направление Core → App (запрещено), изоляцию Vault в worker и DOM-интеграции в content. Полнота графа проверяется относительно обнаруженных runtime TypeScript-исходников; type-контракты проверяются через tsc. Classic reader и каталог удалены, тестовые стенды собираются из реальных модульных импортов. ESLint и Prettier используются только при разработке. `dist` — генерируемая папка, её не редактируют вручную.

Интерфейс использует общую TypeScript-реализацию `app/shared/theme.ts`: установка data-theme на документе без фоновых задач. Производительность адаптера и observer проверяется отдельным браузерным стендом. Контроллер не должен зависеть от темы.

Поэтапная миграция к App + Core описана в [плане архитектурного рефакторинга](../../../../project/plans/extension-architecture-migration.md). Фактические пути обновляются по мере переноса.

Граф семи независимых сборок объединяет все наблюдаемые рёбра импортов общих модулей. Core не зависит от App, entrypoints, Vue или Pinia. Модули страницы доступны только её собственному view и entrypoint; domain, setup, shared и другие страницы не импортируют page-local код. Те же правила проверяются для исходных TypeScript-импортов и реэкспортов, включая type-only, import() в типах, декларации и оба script-блока Vue SFC. `npm run check:source-graph` входит в verify и не заменяет проверку runtime-графа.

Публичные точки входа восьми Platform Tools экспортируют фабрики, адаптеры и типизированные контракты. Прикладные потребители используют API каталога Tool; `type.ts` остаётся источником деклараций. Переход на единый импорт выполняется без изменения транспорта, политики доступа и сигнатур. Vault остаётся отдельным доверенным модулем.

Проверка границ запрещает прямой импорт внутренних файлов Platform Tools и интеграций ChatGPT/GitHub из других модулей, включая type-only импорты. Допустимы импорт каталога и его index.ts; внутренние импорты внутри самого модуля сохраняются. Vault проверяется отдельными правилами доверенного контекста. Тестовые стенды могут проверять внутренние реализации напрямую.

`core/platform/event.ts` предоставляет общий тип EventPort и подписку с возвратом функции снятия слушателя для Tabs, Permissions и Alarms. Сохраняются исходный listener, receiver события, синхронная регистрация и ошибки платформы; политика повторов и жизненный цикл остаются у вызывающего кода.

Options и Dashboard используют `app/shared/smart-start-preview.ts` для одинакового предпросмотра стартовых инструкций. Валидация выполняется первой, отключение запуска сохраняет прежний текст. Popup сохраняет отдельный сценарий предпросмотра нескольких шаблонов.

TypeScript-проверка охватывает все `src/**/*.ts`, включая декларации, а Vue-проверка — все `src/app/view/**/*.vue` и entrypoints. Существующие типовые и browser-fixtures сохраняются. Ручной перечень перенесённых production-модулей и устаревшие параметры проверки JavaScript удалены. Новые production-файлы не требуют ручного добавления в tsconfig.
