# Миграция архитектуры расширения

> Архив выполненного рефакторинга. Миграция включена в релиз 4.5.0; записи ниже описывают последовательные исторические ревизии, а не текущий состав кода. Актуальная структура — [слои приложения](../../apps/extension/architecture/sections/layers.md). Ручная приёмка реального ChatGPT отмечена отдельно в PR #23.

Основа: Blind, `apps/client` на ревизии `e0637b12a1c0c6e156130f248f1866cee99ffa58`. Базовая версия ChatForge AI 4.4.0; рабочая ветка от development. Это план рефакторинга, а не новый релиз.

## Целевая структура

```text
src/
  app/
    domain/
    features/
    layouts/
    overlay/
    providers/
    setup/
    stores/
    view/
    shared/
  core/
    app/
    dom/
    http/
    lib/
    media/
    types/
    integrations/
      chatgpt/
      github/
    platform/
      adapter/
      runtime/
      tool/
  assets/
  config/
  entrypoints/
```

Создавать каталоги по мере появления реальных модулей, без пустых заглушек. Core не импортирует App или Vue. Прикладные модели, оркестрация, политики и специализированные защищённые репозитории принадлежат app/domain; инфраструктура предоставляет технические возможности. Состояние сессий остаётся у соответствующего runtime, а не в Pinia. Контексты worker, content script и страницы независимы.

## Этапы

1. Перенести интеграции ChatGPT и GitHub в core/integrations без изменения исходных байтов; обновить сборку, тестовые пути, lint и документацию.
2. Разделить платформенную инфраструктуру и прикладную логику. Выделить Tools с публичными index.ts, tool.ts, type.ts и адаптерами; переносить по одному контракту, не вводить универсальный доступ к защищённым данным.
3. Выделить прикладные домены и типизированный API. Сохранить форматы сообщений, идентификаторы, хранилища, ревизии согласия, lease, привязку к чату, предотвращение повторной отправки и миграции.
4. Проверить TypeScript и Vite в изолированном MV3-прототипе: отдельные entrypoints, CSP, размер ZIP/dist, отсутствие удалённого кода, запуск worker и content script. Не добавлять зависимости в production до подтверждения проверок.
5. Переносить UI на Vue 3 и Pinia по одной странице; app/view, features, shared, layouts, overlay, providers, setup и stores. Сохранять существующее поведение, доступность, темы и размеры popup; не смешивать перенос с редизайном.
6. Удалять временные мосты только после эквивалентности сценариев и зелёного CI. Обновить техническую документацию, AGENTS и правила импортов.

## Контроль

После каждого этапа: npm run verify, сравнение состава dist, Visual CI для затронутых сценариев, документация. До смены сборщика дополнительно сравнить побайтово runtime-файлы при чистом переносе. Для изменений транспорта и хранения проверять реальный браузер, строгий consent, Vault, миграцию и восстановление. Не изменять опубликованные теги, разрешения, версию или release guard ради рефакторинга. Не сливать непроверенный PR.

Vue, TypeScript, Vite и Pinia — целевые решения, а не уже установленный стек. Базовые реализации восьми Platform Tools добавлены: locking, storage, messaging, tabs, scripting, permissions, alarms, clipboard. Это промежуточный JS API, не окончательные TypeScript-контракты. Storage пока ограничен session, Messaging — частью исходящих вызовов, Tabs — worker. Не считать интеграцию всех вызовов Chrome завершённой.

## Актуальное состояние TypeScript/ESM этапа

Production в рабочей refactor-ветке использует TypeScript/ESM и семь автономных entrypoints. Worker и content собираются через esbuild, все пять страниц (Privacy, Options, Popup, Dashboard, Orchestrator) — через Vite/Vue SFC toolchain. Восемь Core Tools имеют публичные TypeScript API; classic builder, reader, catalogs и переходные globals удалены. Pinia используется для UI-проекций там, где необходим общий реактивный store, а не для владения runtime-сессиями.

Dashboard: финальная ревизия 76642c5 прошла все пять CI workflows; 138 сценариев Vanilla/Vue, 0 px максимального расхождения, установленный контроллер и очистка приватного черновика подтверждены. Orchestrator: ac5672c прошла все пять workflows после повторного Vite Probe. Production-переход 004366a подтвердил 204 сценария, 0 px и очистку Vue-контейнеров при отзыве согласия; размер пакета 933812 bytes. Полный gate этой ревизии не закрыт из-за форматирования и повторяющегося таймаута RPC согласия при перезапуске браузера в Vue Probe. Исправление форматирования и перенос native renderers в test-only reference подготовлены в fadac6c.

После этапа 5.7 все пять страниц находятся в app/view, общие стили, тема и admission gate — в app/shared, worker/content composition roots — в app/setup, семь входов сборки — в src/entrypoints. В src остаются только app, core и entrypoints; assets остаются в существующем каталоге упаковки. Не создавать пустые каталоги ради буквального совпадения с Blind. Этап 6 проверяет публичные API, направление зависимостей, оставшиеся мосты и полный CI. Сохранить test-only Vanilla references и действующие native form adapters, пока их замена не подтверждена отдельными проверками. Это состояние рабочей ветки, не новый опубликованный релиз.

## История: аудит границ и перенос доменов

- Перенесены девять файлов settings, sessions, orchestrator и automation (включая контроллер в automation/runtime), без изменения содержимого. Lease, Smart journal RPC и privacy shutdown выделены из background.js; manager перенесён в домен sessions и отделён от чистого summary. Перенесены Vault, Settings, Sessions и Smart Task repositories. Перенесены оставшиеся 13 файлов Orchestrator и Privacy в домены и app/setup/worker без изменения содержимого; src/platform/chrome удалён. Из manager выделен queue-scheduler с инъекцией допуска, конфигурации и сериализованного pump. Из manager выделен Profile Service с внедрением проверки маршрута, preferences и защищённой записи. Выделены Session State Repository и Session Service для report/record; общая сериализация и защищённая запись истории остаются прежними. Выделен Chat Runtime Service (listTabs/requireRoute/send/connect), который получает Tabs, Messaging и inject через зависимости; проверки допуска и порядок запуска остаются у manager. Выделен Queue Execution Service (enqueue/pump): дедупликация, лимиты, удаление из очереди до START, повторная проверка маршрута и согласия, фиксация неподтверждённого запуска. Выделен Manager Commands API (execute): маршрутизация прежних команд, refresh, остановка/пауза/возобновление, журнал и конфигурация. Sender gate и сериализация остаются у manager. Выделен Lifecycle Service: закрытие/навигация вкладок, отзыв разрешений, drain/reset и stop barrier. Manager оставляет композицию, sender gate и общий serial executor. Восемь запланированных модулей manager выделены; начата декомпозиция automation controller: выделены log и reporter, сохранены logRevision, reportSequence и форматы сообщений. Выделены Automation Timers: два независимых таймера с внедрёнными часами, отменой, callback и сохранением абсолютного дедлайна у контроллера. Выделен Effect Admission Service: один ожидающий запрос, дедупликация по виду эффекта и объекту, отмена таймера, проверка актуальности и передача одноразового разрешения контроллеру. Выделен Smart Journal Service: транспорт прежнего RPC, проверка канонического маршрута и локальное состояние аннулирования checkpoint; переходы, lease, резервирование и подтверждение остаются у контроллера. Выделен Smart Attempt Service: резервирование и подтверждение, формирование checkpoint, проверка актуальности ответа и передача ошибок контроллеру. Счётчик, DOM, решение о начале записи и переходы остаются у контроллера. Выделен Technical Recovery Service: собственное состояние и бюджет, задержки, проверка маршрута и черновика, аннулирование checkpoint до Retry, одноразовый допуск и подтверждение генерации. Контроллер внедряет контекст и эффекты. Выделен Smart Continuation Service: чтение статуса, кэширование плана, лимит ожидания, формирование промпта и callbacks остановки/паузы/отправки. Чистая модель решений и запись nextState при отправке не меняются. Выделен Submission Service: владение активной попыткой, подготовка composer, повторные проверки перед Send, резервирование, допуск и подтверждение. Контроллер сохраняет общие переходы, счётчики и commit состояния. Выделен Navigation Service: проверка связи нового чата с активной формой и лентой, ограниченное ожидание DOM, перенос lease, запрет переноса защищённой попытки и освобождение lease при устаревшем ответе. Контроллер сохраняет route, manual, creation и переходы общего состояния. Выделен Manual Interaction Service: ручная отправка, остановка, Retry, редактирование и отмена признаков создания чата при переходе по ссылке. Сохранены фильтрация trusted events, аннулирование checkpoint и проверка token при поздней ошибке. Observer владеет подписками, контроллер — общими переходами и turn state. Выделен Generation Lifecycle Service: наблюдаемая генерация, pending, manual, стабилизация завершённого ответа, стартовые инструкции Smart Task и Classic continuation; контроллер сохраняет порядок общих проверок и управление запуском. Выделен Run Lifecycle Service: явное состояние запуска, begin/stop/pause/resume/hold, lease, восстановление checkpoint, дедлайн и очистка ресурсов; контроллер соединяет сервисы, формирует status и маршрутизирует команды. Выделен Orchestrator Bridge Service: подготовка черновика и одиночный обмен через порт, проверки допуска, маршрута и редактора, подтверждение отправки и стабильность ответа, отмена и очистка ресурсов. Общий leaseState разделяется с Run Lifecycle и ручной проверкой. Выделен Controller Commands API: входящие RPC, проверка источника и согласия, route guard, ручная проверка Smart Task с общим lease, обработка статуса и ошибок запуска. Контроллер регистрирует слушатели и соединяет сервисы. Выделен Controller Status API: worker snapshot, публичный status, диагностика, Smart Waiting/Recovery, признаки неопределённости и восстановления; прежние форматы сообщений и порядок report сохранены. Начат аудит границ композиции: общие технические callbacks имеют единый источник, добавлены интеграционные проверки собранного content script. Зафиксированы владельцы состояния и зависимости перед типизацией. Устранена прямая зависимость Core ChatGPT Adapter от Smart Task policy: Core предоставляет проверку структуры абзаца, App интерпретирует статусы. Начата подготовка публичных TypeScript-контрактов восьми Platform Tools в type.ts, без изменения JS-сборки. Устранена обратная зависимость GitHub integration от Orchestrator policy. Начата проверка реализаций Platform Tools через JSDoc/checkJs. Типизированы нативные адаптеры и публичные index.js. Подключён отдельный CI typecheck с фиксированной версией компилятора. Далее подтвердить полный gate. Сохранять порядок сборки и проверять все потребители исходных путей.
- Отдельно классифицировать privacy, Vault и миграции: технические примитивы в Core, прикладные admission, политики, репозитории и протоколы в App. Не расширять доступ к данным через общий Storage Tool.
- Перед переносом UI завершить использование общих Tools там, где это устраняет дублирование. Не добавлять пустые адаптеры и не менять поведение ради формальной унификации.
- Сохранить публичные файлы dist и сравнить полные проверки, включая Visual, strict privacy и Vault, на одной ревизии. Visual, strict privacy и Vault прошли на c75118e; Verify той ревизии остановился на форматировании. Полный gate (Verify, Visual, Documentation) подтверждён на 04d9970; каждый следующий коммит требует повторного gate.

### Аудит Automation Runtime (этап 3.27)

Ревизия для аудита: `91f1e33`. Контроллер — 496 строк, 16 выделенных модулей. Полный gate Extension / Verify, Extension / Visual и Documentation / Verify успешен на этой ревизии. Новые коммиты требуют повторной проверки.

| Состояние / контракт | Владелец | Допустимые потребители |
| --- | --- | --- |
| run: mode, token, deadlineAt, settings, восстановление | Run Lifecycle | композиция, status, admission, команды, bridge |
| generation, pending, manual | Generation Lifecycle | submission, recovery, navigation, manual interaction, Smart continuation |
| attempt и composer ownership | Submission | admission, Smart Attempt, Run Lifecycle, status |
| recovery и recoveryChecks | Technical Recovery | admission, checkpoint, статус |
| checkpointId и очистка | Smart Journal | Run Lifecycle, Smart Attempt, recovery, manual interaction |
| leaseState.token | bridge и ручная проверка под одним mutex | lifecycle, команды, privacy stop |
| reportSequence / logRevision | reporter / log | status, worker RPC |

Выводы:

- Контроллер должен оставаться composition root для content script. Порядок inspect (deadline/navigation/restore/recovery/barrier/submission/generation) и однократное потребление permit нельзя разносить по независимым наблюдателям.
- Несколько фабрик получают callbacks к сервисам, созданным позже. Это допустимо только при отсутствии эффектов во время конструктора. Регистрация слушателей выполняется после композиции. Интеграционный тест собранных settings/content проверяет запуск, повторную инъекцию, lease, отправку и отзыв согласия.
- Объект run всё ещё доступен на запись нескольким сценариям. Не превращать его в общий store. В TypeScript разделить read-only представления, команды переходов и mutable ownership. Аналогично pending и attempt сохраняют идентичность объекта до подтверждения; нельзя заменять их копиями в guards.
- Обратная зависимость Core -> App в ChatGPT Adapter устранена на этапе 3.28: `hasStandaloneFinalParagraph(turn, expectedText)` проверяет только DOM, `createSmartStatusReader` в App интерпретирует маркеры и отключённые статусы. ESLint запрещает четыре прикладных глобальных имени в Core ChatGPT integration; отдельный тест загружает адаптер без App. Это локальная гарантия, не полный аудит всех глобальных связей Core.
- Повторяющиеся транспорт, время и проверки состояния сведены к общим узким callbacks в composition root. Не вводить общий service locator и не переносить прикладные проверки в Platform Tools.
- Найден конфликт повторной инъекции: глобальный const ToolMessaging объявлялся до singleton guard контроллера. Использован переобъявляемый var, как в settings.js; повторная инъекция обоих собранных файлов покрыта тестом. Переход на изолированный entrypoint остаётся задачей Vite.
- Classic scripts и глобальные имена — временная сборочная граница. До Vite необходимо типизировать route/turn context, attempt/permit, run transitions, checkpoint и RPC payload/reply; внешние данные валидировать на границе. Не считать перенос папок завершением перехода на TS.
- Не начинать Vue/Pinia до полного gate и изолированного MV3-прототипа. Реальный Chrome и опубликованная сборка не заменяются VM-тестом.

### Этап 3.29 — контракты Platform Tools

- Для locking, storage, messaging, tabs, scripting, permissions, alarms и clipboard добавлены `type.ts`. Интерфейсы описывают текущие узкие операции; отсутствие/ошибки данных не подменяются значениями по умолчанию. Transport и storage возвращают unknown, валидация остаётся у App. Tabs и Scripting параметризованы нативными типами, которые будут привязаны к адаптерам при миграции.
- `tsconfig.contracts.json` включает только контракты и compile-only примеры `tests/types/platform-tools.ts`. Проверка: `tsc -p tsconfig.contracts.json` из apps/extension при наличии компилятора. Локальная копия новых файлов проверена TypeScript 5.8.3 в strict/noEmit. Компилятор не добавлен в package.json, CI пока не проверяет соответствие JS-реализаций этим типам; файлы не попадают в dist.
- Обратная зависимость GitHub -> Orchestrator устранена на этапе 3.30. Core `client.js` содержит read-only GET-клиент с фиксированным origin, ограниченным набором endpoints и общим таймаутом. App `api/github-verification.js` сохраняет проверку SemVer, релиза, CI и утверждённой ревизии, включая обработку 404/409. ESLint запрещает прикладные имена внутри GitHub integration. Тесты разделённой загрузки и сетевой границы проверяют транспорт без App.
- Vault reviewed: криптография, ключи, транзакции и CAS получают авторизацию через внедрённую функцию и не обращаются к моделям App напрямую. Это статический обзор исходников, не полная проверка безопасности.

### Этап 3.31 — проверка реализаций Platform Tools

- Все восемь `tool.js` связаны с существующими `type.ts` через JSDoc. `allowJs/checkJs/strict/noEmit` проверяют реальные тела фабрик, а не только декларации. Добавлены StorageAdapter и AlarmsAdapter; SerialExecutor уточнён до Promise<T> согласно сигнатуре Promise.then. Исполняемые инструкции не менялись.
- Новый compile-only сценарий `tests/types/platform-tools-implementation.ts` вызывает фабрики и проверяет типы результатов, аргументов и запрещённых операций. Локальная воспроизведённая копия восьми фабрик, контрактов и нового сценария проверена TypeScript 5.8.3 без ошибок.
- Нативные адаптеры и index.js пока не входят в checkJs. Следующий шаг — типизировать ограниченные порты платформы и фабрики публичных API, не выдавая неизвестные ответы RPC за проверенные данные. TypeScript пока не установлен в зависимостях расширения, поэтому npm run verify не запускает этот компилятор автоматически.

### Этап 3.32 — типизация публичных фабрик и нативных портов

- Все восемь `index.js`, восемь `tool.js` и семь `adapters/*.js` включены в строгий checkJs. Типы платформы структурные: контракты описывают используемые методы, не претендуя на полную типизацию Chrome API. Для default storage session добавлен минимальный ambient port только в tests/types.
- ToolMessaging имеет перегрузки для runtime, tabs и обоих портов. Существующее ленивое разрешение API сохранено; аннотации приведения типов в адаптере не меняют runtime. Типы ограничивают вызовы публичной фабрики, но не заменяют проверки разрешений и admission.
- Локальная воспроизведённая копия проверена TypeScript 5.8.3 (exit 0), включая пять отрицательных проверок публичных API. Автоматический typecheck в CI ещё не подключён.
- Visual на 715c2f2 остановился в orchestrator-check.cjs:161 при сохранении проекта. Лог PROJECT_SAVE_UI: оставалось сообщение Planner о пустом поле, хотя native validity перед отправкой была успешной. Это наблюдение, а не установленная причина; тест не ослаблялся. Следует подтвердить актуальный Visual и при воспроизведении проверить синхронизацию DOM и draftNodes.

### Этап 3.33 — CI typecheck и диагностика Visual

- `npm run typecheck:contracts` запускает TypeScript 5.8.3 через npm exec с точной версией, strict/checkJs/noEmit. Extension / Verify вызывает эту команду отдельным обязательным шагом перед обычным verify. Компилятор загружается из npm при отсутствии в кеше; package-lock и runtime-зависимости не изменены. Это закрепление версии инструмента, не автономная offline-сборка.
- Исправлены два замечания Prettier на aeafcd4; в Messaging типизированная локальная ссылка сохраняет receiver и ленивое разрешение порта, а конфигурация форматируется согласно diff.
- Visual дважды завершился тайм-аутом сохранения проекта. Предыдущий лог содержит editor.hidden=true, title=Задачи и старое сообщение Planner. Это совместимо с промахом по соседней кнопке после смены viewport, но не доказывает его. Для финального сохранения fixture использован Puppeteer Locator с ожиданием стабильного bounding box и сохранены исходный тайм-аут, проверка native validity и ожидание названия проекта. Добавлен обязательный assert реального submit и диагностика click/submit/noticeHidden/project selection на ошибке. Production UI и механизмы валидации не изменены. Причина считается не подтверждённой до результатов нового Visual.

### Этап 3.34 — контракты ChatGPT Integration

- Добавлен `core/integrations/chatgpt/type.ts`: ChatRoute, CreationEvidence, ChatContext, ChatSelectors, DiagnosticCheck, Adapter, Composer и Observer. Наблюдаемые DOM-состояния остаются nullable; неизвестный статус не превращается в разрешение на действие. Контекст id может быть undefined при отсутствии локального сопоставления.
- JSDoc связывает три действующих JS-модуля с контрактами; strict checkJs включает DOM/DOM.Iterable и проверяет тела фабрик. Типизированы границы DOM, таймеры и подписки, без изменения селекторов, фильтров защитных статусов, времени ожидания или разрешений. При поиске локального диалога создание читается из стабильного синхронного callback; runtime проверки сохраняются. Приведения DOM-типов описывают используемые свойства, не являются runtime-валидацией.
- Добавлены пять отрицательных compile-only проверок nullable и независимости Core от Smart Task. Новый обязательный CI typecheck должен подтвердить реализацию; отдельная локальная проверка этих файлов пока не выполнялась.
- Далее — контракты Automation Runtime: run state, turn/pending, submission attempt, effect permit, checkpoint и RPC. Не заменять проверки runtime одной типизацией.

### Этап 3.35 — базовые контракты Automation Runtime

- Добавлен `runtime/type.ts`: настройки после валидации, run state, Smart status/decision, pending turn, manual/creation evidence, submission attempt, recovery и discriminated union для effect request. Mutable identity attempt/pending/recovery сохранена; permit не является самостоятельным разрешением вне runtime-проверок.
- JSDoc подключён к двум реальным фабрикам: Automation Timers и Effect Admission. Обе включены в обязательный strict checkJs; тип handle допускает null при очистке. Перегрузки authorize ограничивают соответствие submit/attempt и retry/recovery, внутреннее приведение описывает этот контракт. Исполняемые инструкции не менялись.
- Добавлены пять отрицательных compile-only проверок. Остальные runtime-сервисы и создание run state пока не проверяются компилятором; модели предварительные, уточнять при подключении реализаций. Локальный typecheck этой ревизии не выполнен, требуется CI.
- Исправлен точный Prettier diff трёх ChatGPT Integration файлов на 4fe5a49; обязательный typecheck на той ревизии был успешен.
- Далее — типизация Run Lifecycle/Generation Lifecycle и Smart policy, затем journal/RPC. Внешние payload остаются непроверенными до runtime validation.

### Этап 3.36 — Lifecycle Services

- Run Lifecycle и Generation Lifecycle включены в strict checkJs. Контракты описывают узкие зависимости, переходы запуска, владельцев pending/manual/generation и статусы с generic TStatus. Добавлены SmartCheckpoint и модели ответов lease/journal; checkpoint остаётся unknown до существующей проверки validSmartCheckpoint. Старые checkpoint могут не содержать responseHistory, настройки при восстановлении дополняются defaults.
- JSDoc и присваивание проверенного checkpoint не изменяют переходы, дедлайны, получение/освобождение lease, порядок privacy check и подтверждение хода. Приведение ctx.turn сохраняет прежнюю обработку исключения контроллером; это не новая runtime-гарантия. Type guard является контрактом внедрённого валидатора, сам валидатор ещё не включён в checkJs.
- Добавлены пять отрицательных compile-only проверок lifecycle. Локальная проверка нового коммита не выполнялась; требуется обязательный CI typecheck. Исправлен точный Prettier diff runtime/type.ts на 55db93e, на котором typecheck прошёл.
- Далее — типизация Smart policy и Submission/Recovery; отдельная проверка внешних RPC и checkpoint validators остаётся обязательной.

### Этап 3.37 — Smart Task Policy

- В обязательный strict checkJs включены protocol.js, state-machine.js, prompts.js, smart-continuation.js и общий settings.js. Типизированы пользовательские маркеры, частичные настройки, вход решения, допустимые пары action/reason, nullable prompt, reader и callback-порты. Пять отрицательных compile-only проверок охватывают неизвестные статусы, неверные решения и непроверенный checkpoint.
- Сохранены правила разбора маркеров, защитные паузы, лимиты, тексты подсказок, таймеры и существующие проверки settings/checkpoint. Динамические ключи и DOM получают узкие JSDoc-приведения; они не являются runtime-валидацией. Checkpoint predicate работает с исходными проверками, без изменения схемы хранения. Внутренний helper результата использует tuple union, а выбор шаблона сохраняет JS-преобразование ключа null в строку.
- Исправлен точный Prettier diff предыдущей ревизии 3a0406e, на которой обязательный typecheck был успешен. Новые файлы требуют подтверждения CI; локальная проверка не выполнялась.
- Далее — Submission, Technical Recovery и Smart Attempt/Journal, затем типизация всей композиции и публичных RPC.

### Этап 3.38 — Submission и Technical Recovery

- Выделены контракты зависимостей `submission.type.ts` и `technical-recovery.type.ts`; общие модели attempt, recovery и permit остаются в runtime/type.ts. Обе реализации включены в обязательный strict checkJs; добавлены пять отрицательных compile-only проверок.
- Сохранены проверки идентичности хода и permit, резервирование/подтверждение Smart Task, запрет повторной отправки при незавершённой попытке, таймауты и бюджет восстановления. В Submission advance добавлен защитный ранний возврат при отсутствии attempt (контроллер уже проверяет current() перед вызовом); остальные переходы не менялись. Приведения DOM описывают существующие предположения, не добавляют runtime-гарантии.
- Исправлены шесть точных hunks Prettier settings.js на b1d1809. TypeScript предыдущей ревизии прошёл. Новый typecheck требует подтверждения CI, локально не выполнялся.
- Далее — Smart Attempt и Journal, затем оставшиеся runtime-сервисы, композиция и RPC.

### Этап 3.39 — Smart Attempt и Smart Journal

- Введены отдельные `smart-attempt.type.ts` и `smart-journal.type.ts`; обе реализации включены в strict checkJs. Шесть операций журнала описаны tuple union, ограничивающим аргументы reserve/confirm/check/take/clear/review. Run Lifecycle использует общий контракт вместо дублирования сигнатур. Внутренний RPC envelope сохраняет прежний формат; worker RPC пока не типизирован.
- Durable route отражает существующую проверку идентичности, наличие thread и turn key. CheckpointCandidate допускает nullable startedAt и текущие настройки; полученный checkpoint остаётся unknown до validSmartCheckpoint. Типы не заменяют проверки lease, согласия и сохранения в worker. Порядок reserve/confirm/clear, dedup и токены не изменены; request использует деструктуризацию tuple вместо отдельных параметров.
- Пять отрицательных compile-only проверок, исправлены два точных Prettier diff предыдущей ревизии. Typecheck на 8189fe7 прошёл; новый CI требует подтверждения, локальный typecheck не выполнялся.
- Далее — Navigation/Manual Interaction, Log/Reporter/Status и Controller Commands; затем проверка всей композиции и worker RPC.

### Этап 3.40 — Navigation и Manual Interaction

- Выделены `navigation.type.ts` и `manual-interaction.type.ts`; оба сервиса включены в strict checkJs. Пять отрицательных compile-only проверок, включая совместимость обработчиков с Observer. Core CreationEvidence учитывает null в предыдущих thread ID, который может вернуть getAttribute.
- Navigation явно останавливается при отсутствующем маршруте или токене до отправки LOCK_MOVE; добавлен регрессионный тест обоих случаев. Существующие проверки локального/канонического маршрута, reservationStarted, таймаута и устаревшего lease сохранены. Приведение creation evidence отражает существующее предположение о происхождении первого перехода из manual submit. Синтетические события и пользовательские черновики по-прежнему защищены прежними условиями Manual Interaction.
- Исправлен TS2322 предыдущей ревизии в smart-journal.js: удалён несовместимый default extra={}, spread undefined сохраняет прежний RPC envelope. Новый CI требует подтверждения, локальный typecheck и тесты не выполнялись.
- Далее — Log/Reporter и Controller Status, затем Orchestrator Bridge/Commands и композиция.

### Этап 3.41 — Log, Reporter и Controller Status

- Выделены log.type.ts, reporter.type.ts и controller-status.type.ts. Три существующие реализации включены в обязательный strict checkJs. SessionSnapshot описывает только прежние поля отчёта, ReportedSessionSnapshot добавляет instanceId/reportSequence; публичный статус дополнительно включает диагностику, ограниченный preview настроек и инкрементальный log snapshot. Privacy-denied status выделен в отдельную ветку без диагностики и настроек.
- Пять отрицательных compile-only проверок охватывают отсутствие DOM и журнала в worker snapshot, privacy-denied статус, необязательные log entries и допустимый уровень событий. Это проверка публичного интерфейса, не гарантия очистки произвольного RPC payload: worker validation и композиция контроллера остаются отдельными этапами.
- Изменения в трёх runtime-файлах только JSDoc. Сохранены dedup отчётов, порядок report/deadline/context, sequence guard при позднем сбое и log revision. Исправлен точный Prettier diff manual-interaction.js на e991e20, где typecheck прошёл. Новый typecheck требует подтверждения CI, локальные проверки не выполнялись.
- Далее — Orchestrator Bridge и Controller Commands, затем типизация композиции контроллера и полный gate.

### Этап 3.42 — Orchestrator Bridge и Controller Commands

- Выделены orchestrator-bridge.type.ts и controller-commands.type.ts, обе реализации включены в strict checkJs. Общие ContentRuntimePort, ContentPrivacyPort и DraftLeaseState описывают используемые возможности. ControllerCommand описывает исходящие команды, receive принимает unknown; CommandCandidate и DraftRequest отражают legacy dispatch, а не полную проверку внешних данных. Ответы порта, публичный статус и RPC reply типизированы отдельно.
- Сохранены проверки sender, consent, route, journal, таймаутов и владения lease. Приведения DOM и кандидатов не заменяют проверки. В ready явный Boolean сохраняет прежнюю truthiness; пустой discriminator при nullish type не меняет dispatch. Исправлен повторный Prettier diff в Manual Interaction через локальную ссылку и отдельный trusted guard.
- Добавлены пять отрицательных compile-only проверок. Typecheck предыдущей ревизии успешен; локальный typecheck и тесты новой ревизии не проводились, требуется CI.
- Далее — Controller Composition, privacy client и узкие внешние порты; только после проверки связей считать типизацию runtime завершённой.

### Этап 3.43 — Controller Composition

- Реальный controller.js включён в обязательный strict checkJs вместе с turn.js, policy.js и Privacy Client. Типизированы составные зависимости, shared timer/lease/transport ports, callbacks, status и singleton guard; ambient declaration описывает только используемые Chrome API. Не добавлены runtime imports или новые зависимости. Raw transport возвращает unknown; существующие consumer contracts получают явно обозначенные candidate shapes, не доказательство валидности ответа.
- Уточнены nullable-границы: Smart Continuation останавливается без pending, контроллер останавливается без route. SameTurn нормализует прежнюю truthiness до boolean. Privacy Client явно проверяет object, ok и numeric revision до принятия согласия; расширен существующий регрессионный тест malformed replies. Прочие guards, идентичность объектов, порядок подписок и отправки сохранены. Добавлены четыре отрицательные compile-only проверки.
- Исправлены пять точных hunks Prettier на 70e9180, где typecheck прошёл. Новый typecheck всей композиции и полный verify/visual ещё требуют подтверждения CI; локальные проверки не проводились.
- После полного gate этап типизации Automation Runtime можно закрыть. Далее — проверка GitHub Integration, Session Manager и worker RPC, затем подготовка фактической TS/ESM сборки и миграции App UI по общему плану. Не считать JSDoc завершённой миграцией всего расширения.

### Этап 3.44 — GitHub Integration Core

- Реальный controller.js и все 17 модулей Automation Runtime прошли обязательный typecheck на 61f3f8c. Extension / Verify остановился на Prettier; исправлены шесть точных hunks четырёх файлов. Полный gate ещё требуется.
- GitHub Core получил type.ts с GitHubResponse, GitHubReadOptions, GitHubRequest и GitHubRepositoryClient. Реальная фабрика client.js включена в strict checkJs; восемь endpoint методов, фиксированный GET, отсутствие credentials и произвольного запроса отражены в контракте. JSON остаётся unknown, без зависимости Core от App. Изменения client.js только JSDoc; сетевое поведение не изменено.
- Добавлены пять отрицательных compile-only проверок. App github-verification.js и orchestrator model пока не включены в checkJs: следующим шагом типизировать проверку release/CI evidence и модели Orchestrator без ослабления runtime validation. Локальный typecheck и сетевые проверки новой ревизии не проводились; требуется CI.
- Далее — App verification и Session Manager / worker RPC, затем TS/ESM и App UI по общему плану.

### Этап 3.45 — Orchestrator Release Domain и GitHub Verification

- Extension / Verify на 95f333a завершён успешно (включая типизацию всей Automation Composition и GitHub Core). SemVer/repository/workflow/tag helpers выделены из общего model.js в release-model.js с отдельным типом ReleasePlan; legacy orchestrator-model.js bundle сохраняет прежний публичный API. Обновлены build, ESLint и четыре тестовых загрузчика.
- GitHub verification включён в strict checkJs; типизированы baseline, preflight и опубликованный release, успешные CI evidence и минимальная конфигурация задачи. JSON обрабатывается через object guard и проверки конкретных полей, а не утверждение типа ответа. Сохранены проверка публичного repo, пустой истории, target tag, SHA, лимита глубины annotated tags, полноты CI и последнего успешного run. Некорректные типы published_at, run metadata, tag object и createdAt отклоняются явно; добавлен регрессионный тест.
- Пять отрицательных compile-only проверок. Остальной Orchestrator model, repository и access ещё не включены в checkJs. Локальные тесты и typecheck новой ревизии не проводились; требуется CI. Следующий шаг — workflow/project/task модели и чистые переходы состояний Orchestrator.

### Этап 3.46 — Workflow, Project и Task models

- Добавлен model.type.ts с workflow templates/nodes, project configuration, task states, agent/transition statuses, artifacts, session history и минимальным persisted task. Реальный model.js включён в strict checkJs; generic task transitions сохраняют дополнительные поля репозитория. Добавлена декларация ES2023.Array для уже используемого findLast без смены runtime target.
- Вход проекта и JSON результата агента принимаются как unknown, проверяются object shape, kind/status, числовые limits и переходы; отсутствующий активный агент/target и отсутствующая context artifact теперь дают явную ошибку вместо неявного TypeError. Сохранены граф review/release, ограничения выполнения, точная ревизия, SemVer и бюджет serialized context. Добавлены пять отрицательных compile-only проверок и регрессионный тест malformed project/envelope. Repository/access и проверка сохранённых записей остаются отдельным этапом; persisted model пока не полный storage contract.
- Исправлен точный Prettier diff release-model.js на 8dde863, где typecheck прошёл. Локальные проверки новой ревизии не проводились; требуется CI. Далее — Orchestrator Repository/Access, затем Session Manager и worker RPC.

### Этап 3.47 — контракты Repository и Access API

- Исправлен TS2322 в orchestratorRecover (reason: string | null) и четыре точных замечания Prettier на f4d21dd. Queue selector теперь принимает минимальные поля задачи, включая TaskSummary.
- Добавлен repository/orchestrator.type.ts: persisted project/task, summaries, раздельные read/write transaction ports и бизнес API. Дополнены метаданные verification claim/attempt. Это пока контракт, а не проверенная реализация адаптеров IndexedDB/Vault.
- Реальный orchestrator-access.js включён в strict checkJs с типами sender, unknown RPC, allowlist, migration status и tuple union исходящих запросов. После прежних проверок аргументов dispatch использует явный switch по разрешённым операциям. Неизвестные имена, в том числе массив вместо строки, теперь отклоняются до открытия хранилища. Сохранены проверки согласия до/после операции, лимит 8, отмена, закрытие store и фиксированные migration error codes. Добавлены пять отрицательных compile-only проверок и регрессия malformed RPC.
- Локальные проверки новой ревизии не проводились; требуется CI. Следующий этап — подключение реального orchestratorBusinessApi и адаптеров хранения к контрактам, проверка records/migration. Не считать полную типизацию репозитория завершённой.

### Этап 3.48 — Orchestrator Business API

- Выделены orchestratorBusinessApi, orchestratorTerminal и orchestratorSummary в repository/business-api.js. Типизированы реальная бизнес-реализация и её порты read/write, внешний GitHub request и checkExternal; сохранён публичный orchestrator-store.js bundle. Обновлены build, ESLint и records test loader.
- Сохранены очереди, snapshot конфигурации, optimistic project version, stale claim/step/revision guards, транзакции и независимая верификация. Добавлены явные проверки наличия autoTurn/verificationClaim и отсутствующего результата проверки; последний случай теперь завершает попытку как failed вместо неявного TypeError. Пять отрицательных compile-only проверок. IndexedDB/Vault adapters и records/migration ещё вне checkJs; типизированный API не доказывает валидность сохранённых данных.
- Исправлены четыре hunks Prettier трёх файлов на 66c2a48, где обязательный typecheck был успешен. Локальный typecheck и тесты новой ревизии не проводились; требуется CI. Далее — реальные адаптеры IndexedDB/Vault и records transaction boundary.

### Этап 3.49 — IndexedDB, Protected Storage и Records

- Реальные orchestrator.js и orchestrator-records.js включены в strict checkJs; типизированы native IndexedDB request/transaction, адаптеры business API, Records transaction ports, vault/lock/admission и batch change. Raw decrypted record остаётся unknown; существующий persisted schema отражён явными assertions в адаптерах, а не полной валидацией payload. Read port не предоставляет write methods; внутренний legacy adapter использует прежний write-capable объект с runtime read-only guard.
- Root проверяет тип generation, projectIds и уникальность; исходный rawRoot сохранён как CAS expected value. Сохранены транзакции, закрытие, проверка consent, generation conflict и атомарный batch. Добавлены пять отрицательных compile-only проверок и регрессия malformed roots. Схема storage и миграция не менялись.
- Extension / Verify на daaf551 завершён успешно. Локальный typecheck и тесты новой ревизии не проводились; требуется CI. Далее — Orchestrator Migration и проверка persistence boundary, затем Session Manager и worker RPC.

### Этап 3.50 — Migration Coordinator и legacy v2

- Добавлен migration.type.ts: общие порты source/vault/lock/consent, legacy v2 manifest, v3 positions/page proof/verification checkpoint и status. Реальные orchestrator-migration-coordinator.js и orchestrator-migration.js включены в strict checkJs; v3 checkpoint и native legacy source пока только описаны контрактами, не проверены компилятором.
- Сохранены выбор протокола, writer fence перед v3, один durable unit за advance, v2 fingerprint, compare-and-swap и подтверждение очистки. Входы Vault остаются unknown; явно проверяются root, manifest, числовые поля и идентификаторы. Нет изменения схемы, порядка очистки или пересчёта fingerprint. Добавлены пять отрицательных compile-only проверок и тест malformed ready root.
- Исправлены пять точных Prettier hunks на a54cb2a, где typecheck адаптеров прошёл. Локальные проверки новой ревизии не проводились; требуется CI. Далее — strict checkJs V3 Checkpoint и Legacy Source, затем Session Manager. Полная runtime-валидация persisted domain records остаётся отдельной задачей.

### Этап 3.51 — V3 Checkpoint и Legacy Source

- Исправлены TS7022 (cursor last) и TS18047 (nullable protected task) и два форматирования из CI на 4f0b9eb. Реальные orchestrator-migration-checkpoint.js и orchestrator-legacy-source.js подключены к strict checkJs; типизированы native IndexedDB callbacks, keepalive, page/position/proof/verification/batch и cleanup receipts. Source rows имеют проверенный ID, но не полный доменный schema. Vault candidate shapes остаются локальными и проверяются действующими guards; сохранены исходные объекты и порядок JSON для digest/CAS.
- Добавлены явные guards отсутствующих bucket/project, неверного типа prompt и ID, malformed verification rows и отсутствующей upgrade transaction. Порядок проверок consent, digest, CAS, receipt и strict IDB transaction сохранён; схема данных не изменена. Пять отрицательных compile-only проверок, тест повреждённых счётчиков checkpoint.
- Локальный typecheck и тесты новой ревизии не проводились; требуется итоговый CI Orchestrator Migration. Далее — устранение замечаний CI при необходимости и Session Manager. Полная runtime-валидация persisted domain records пока не завершена.

### Этап 3.52 — Session Manager: модель, summary, state и service

- Обязательный typecheck всех реализаций Orchestrator Migration прошёл на 8079b6a. Исправлены три замечания форматирования, включая JSDoc member access и compile-only проверки с отдельными callback variables. Полный Verify новой ревизии ещё требуется.
- Введён sessions/type.ts: ManagerSession переиспользует ReportedSessionSnapshot, расширяет legacy/manager stop codes, описывает очередь, profile/preference, state/repository и SessionService. Реальные model.js, summary.js, session-state.js и service.js включены в strict checkJs; generic queueCandidate сохраняет тип элементов очереди.
- Сохранены нормализация и отбор полей отчёта, дедупликация, порядок history/profile/save/arm и privacy revision guard. Некорректные non-object/array snapshots теперь явно отклоняются; неизвестный stateCode и нечисловые timestamps нормализуются в null. Добавлены пять отрицательных compile-only проверок и регрессия malformed summary / отсутствие приватных полей. Session storage assertion сохраняет legacy shape, не заменяет полную runtime validation.
- Локальные проверки не проводились; требуется CI. Далее — Queue Scheduler/Execution, Profile Service, Chat Runtime, затем Manager Commands/Lifecycle/Composition и защищённое Manager Storage / Worker RPC.

### Этап 3.53 — Queue Scheduler и Queue Execution

- Реальные queue-scheduler.js и queue-execution.js включены в strict checkJs с отдельными контрактами таймера/alarm, admission, профилей и минимальным START transport. Использованы существующие AlarmsTool/PermissionsTool и SessionState/SessionService. Chat Runtime transport пока проверяется только как зависимость Queue Execution.
- Сохранены лимиты concurrency/queue, stagger, удаление очереди до отправки, повторная проверка route/consent и отсутствие replay. Nullable timer/when обработаны явно; некорректный non-object/array ответ START классифицируется как start_unconfirmed до передачи в Session Service, исключение без message безопасно передаётся в summary. Это не полная runtime validation ответа контроллера.
- Добавлены пять отрицательных compile-only проверок и два regression tests (persist-before-send/invalid reply, denied admission after connect/no replay). Исправлено форматирование sessions/type.ts из CI 2a503e3, где typecheck прошёл. Локальные проверки новой ревизии не проводились; требуется CI. Далее Profile Service и Chat Runtime, затем Manager Commands/Lifecycle/Composition.

### Этап 3.54 — Profile Service и Chat Runtime

- Реальные profile/service.js, chat/runtime/service.js и content-script.js включены в strict checkJs с отдельными type.ts. Публичный Chat Runtime принимает узкий набор команд менеджера, START payload переиспользует ControllerCommand, raw reply остаётся unknown; native scripting port использует существующий ToolScripting. Queue Execution переиспользует ProfileService и ChatRuntime ports, сохраняя START-only границу.
- Сохранены наследование настроек, валидация, переименование пресетов, временные профили и порядок сохранения при promotion. Типизированы вкладки и route guard; отсутствие неявного retry/injection сохранено. Queue Execution дополнительно требует допустимый mode в START reply, не полную валидацию controller status. Добавлены пять отрицательных compile-only проверок, расширен тест malformed START и по одному регрессионному тесту профилей и транспорта. Исходные тесты сохранены.
- Исправлены три hunks форматирования queue-start-boundary.test.cjs на 97294df, где typecheck прошёл. Локальные проверки новой ревизии не проводились; требуется CI. Далее Manager Commands/Lifecycle, затем Manager Composition и Manager Storage / Worker RPC.

### Этап 3.55 — Manager Commands и Manager Lifecycle

- Реальные manager-commands.js и lifecycle.js включены в strict checkJs с отдельными контрактами команд, результатов, serial executor, permission/tab events и lifecycle ports. Использованы существующие ProfileService/ChatRuntime/SessionService/QueueExecution/QueueScheduler. ManagerCommand описывает запрос UI; проверка сырого входящего RPC остаётся на этапе worker composition.
- Общая requireManagerStatusReply вынесена в sessions/model.js и переиспользуется очередью, менеджером и permission removal. Необъектные, rejected и неизвестные mode ответы не записываются как подтверждённое состояние. При неудачной остановке сохраняется active session metadata. LOG проверяет numeric tab ID и array shape, ограничивает 1000 entries без утверждения полного LogEntry schema. Сохранены порядок drain/save/cancel, stop barrier, повторные проверки consent и отсутствие replay.
- Добавлены пять отрицательных compile-only проверок и две регрессии malformed/rejected stop. Extension / Verify на 4d92413 успешно завершён. Локальные проверки новой ревизии не проводились; требуется CI. Далее Manager Composition и Manager Storage, затем Worker RPC. Полная runtime-валидация persisted records и входящих RPC остаётся отдельной задачей.

### Этап 3.56 — Manager Composition и Manager Storage

- Исправлен TS2339 на 0fa9dd8: STOP_ALL выделен в отдельный вариант ManagerCommand. Реальные manager.js и manager-storage.js включены в strict checkJs; типизированы композиция platform/host, общие worker sender/runtime ports, preferences, protected manager record, migration/consent/lock/vault и read-only storage RPC. Native Chrome и bootstrap globals пока structural assertions, а не проверенная реализация bootstrap.
- Сохранены исходный формат четырёх коллекций, migration equality, порядок committing/cleanup/ready, preview fence, лимиты и page-specific data projection. Нечисловые ревизии и malformed collection envelopes отклоняются; nested legacy records остаются compatibility assertions. Session report revision принимается как unknown до существующей проверки равенства. Входящий MANAGER candidate пока не имеет полной runtime schema, sender/admission/operation checks сохранены.
- Пять отрицательных compile-only проверок, две регрессии invalid legacy data/no cleanup и malformed report/no active overwrite. Локальные проверки новой ревизии не проводились; требуется итоговый CI Session Manager. Далее — Worker RPC и Privacy/Settings/Vault boundary, затем фактическая TS/ESM сборка и App UI по общему плану.

### Этап 3.57 — Worker RPC: Lease Management

- Обязательный typecheck всей композиции Session Manager прошёл на cf766f2; исправлено единственное замечание Prettier manager.js. Реальные lease-context.js, lease-rpc.js и privacy stop-state.js включены в strict checkJs; добавлены LeaseCommand из ControllerMessage, LeaseTable, LeaseReply и узкие platform/host ports. Сохранена прежняя session storage compatibility assertion; полная проверка каждого сохранённого lease и worker bootstrap ещё предстоит.
- Входящие сообщения принимаются как unknown, проверяются тип команды, числовой целочисленный ID вкладки, top frame и token. Сохранены сериализация, лимит активных чатов, привязка consent revision, owner-only cleanup и консервативная liveness при неизвестном ответе. Release остаётся доступен владельцу при отозванном согласии. Добавлены пять отрицательных compile-only проверок и две регрессии invalid RPC/no storage, uncertain ownership/stale revision/cleanup. Не добавлены runtime dependencies и permissions.
- Локальные проверки новой ревизии не проводились; требуется CI. Далее — Smart Journal RPC/Storage и Privacy Shutdown, затем Privacy/Settings/Vault boundary и worker bootstrap.

### Этап 3.58a — Smart Journal Storage

- Реальный защищённый репозиторий включён в strict checkJs с контрактами записи, CAS, consent, legacy storage, Vault и Web Lock. Checkpoint остаётся unknown до существующего валидатора worker. Сохранены исходный envelope, migration equality, порядок committing/cleanup/ready и отсутствие plaintext fallback.
- Пять отрицательных compile-only проверок и регрессия invalid timestamp/checkpoint on reserved/no cleanup. Extension / Verify на ea99cd3 прошёл после исправления ESLint. Локальные проверки новой ревизии не проводились; требуется CI. Далее — Journal RPC и Privacy Shutdown.

### Этап 3.58b — Smart Journal RPC

- Реальный journal-rpc.js включён в strict checkJs с узкими worker host/platform, unknown RPC fields, отдельным ответом и Popup projection. Проверка operation, numeric tab ID, top frame и token предшествует доступу к журналу. Preview storage остаётся локальной compatibility assertion.
- Сохранены общая lease-сериализация, owner/route/consent, revision CAS, запрет replay, проверка checkpoint и ограниченная view metadata. Добавлены пять отрицательных compile-only проверок и регрессия invalid token/no journal write. Исправлен точный Prettier diff storage из CI a0fd93b. Локальные проверки не проводились; требуется CI. Далее Privacy Shutdown.

### Этап 3.58c — Privacy Shutdown

- Реальный shutdown.js включён в strict checkJs; выделен узкий PrivacyShutdownHost с Manager и Orchestrator lifecycle ports. Unknown stop reply подтверждается только объектом с ok === true; числовые ID вкладок и ошибки транспорта обработаны явно. Сохранены порядок drain/stop, общий lease executor, Web Lock и требования подтверждения перед reset; неопределённые записи не удаляются.
- Пять отрицательных compile-only проверок, расширен тест остановки malformed acknowledgement. Исправлен TS2345 и два hunks Prettier Journal RPC из CI 29e59dd. Локальные проверки не проводились; требуется итоговый CI Worker RPC. Далее Privacy Admission / Consent / Lifecycle, Settings и Vault.

### Этап 3.59a — Privacy Consent и Admission

- Реальные privacy-consent.js и privacy-admission.js включены в strict checkJs; общие контракты PrivacyDecision, ConsentState, persisted record, admission source/reply и storage/lock ports в privacy/type.ts. Invalid state сохраняет nullable revision, неизвестные поля источника допуска проверяются до авторизации.
- Сохранены версия политики, lock order settings → vault, CAS, четыре поля записи и read-back verification, fail-closed admission, точный origin и sender checks, draft preview только для прежней ревизии 0. Production bootstrap не изменён. Пять отрицательных compile-only проверок, тест неверных типов persisted revision/time, расширена проверка malformed expectedRevision.
- Исправлены TS2345 nullable tab ID в shutdown.js явным type predicate и два hunks Prettier из CI b510f74. Локальные проверки не проводились; требуется CI. Далее Privacy Lifecycle и Consent Bridge.

### Этап 3.59b — Privacy Lifecycle и Consent Bridge

- Реальные privacy-lifecycle.js и privacy-bridge.js включены в strict checkJs; типизированы lifecycle state, recovery request, stop marker, storage/lock ports и consent RPC reply. Неизвестный persisted marker проверяется до восстановления, unknown RPC fields — до передачи решения.
- Сохранены порядок lock/stop/reset, барьер admission при ошибке, повторное восстановление записанного решения, привязка ревизии и доверенная privacy page. Пять отрицательных compile-only проверок, тест malformed marker/no consent mutation, дополнительные malformed RPC cases. Исправлен точный Prettier diff privacy/type.ts из CI 6aba3ab, где typecheck прошёл. Локальные проверки не проводились; требуется итоговый CI Privacy. Далее Settings Access / Migration и Vault.

### Этап 3.60a — Settings Access и Settings Migration

- Реальные settings-access.js и settings-migration.js включены в strict checkJs; общие контракты SettingsValue, protected envelope, operation, legacy/Vault ports, repository, access и RPC reply. Использован AutomationSettings, unknown write fields проверяются до построения операции. Legacy preview merge остаётся compatibility assertion.
- Сохранены порядок блокировок и consent checks, CAS, committing/ready, проверка staged record, удаление legacy после проверки и запрет plaintext fallback. Пять отрицательных compile-only проверок, тест malformed protected revision и дополнительные malformed RPC cases. Исправлен точный Prettier diff privacy/type.ts из CI ac808a2, где typecheck прошёл. Локальные проверки не проводились; требуется CI. Далее Vault Crypto / Keys / Secure Storage.

### Этап 3.60b — Vault Crypto и Key Repository

- Реальные vault-crypto.js и vault-keys.js включены в strict checkJs; общие контракты VaultCiphertext, VaultKeyset, VaultSession и KeyRepository в core/platform/storage/vault/type.ts. Расшифрованные данные и IDB keyset остаются unknown до проверки. Native Web Crypto и IndexedDB используются без замены.
- Сохранены AES-GCM, HMAC, AAD, версия 2, канонический Base64, non-extractable keys, проверка пары ключей и транзакция identity/active. Отсутствие или повреждение ключей не разрешает их автоматическую замену. Пять отрицательных compile-only проверок, тест malformed envelopes. Исправлены три hunks Prettier Settings из CI 7f9bd3d, где typecheck прошёл. Локальные проверки не проводились; требуется CI. Далее Secure Storage.

### Этап 3.60c — Secure Storage

- Реальный secure-storage.js включён в strict checkJs; типизированы VaultMetadata, batch change/options, lock и storage ports, IDB transaction result. Записи из IDB и расшифрованные данные остаются unknown до проверки. Результат транзакции возвращается после oncomplete.
- Сохранены версия хранилища, проверка fingerprint, порядок consent/lock, атомарный batch CAS, reservation до шифрования, write budget и отсутствие автоматической замены ключей. Пять отрицательных compile-only проверок, тест malformed write counter. Исправлены два замечания Prettier Vault Crypto/Keys из CI 7b52bdd, где typecheck прошёл. Локальные проверки не проводились; требуется итоговый CI Vault. Далее Worker Bootstrap.

### Этап 3.61 — Worker Bootstrap

- Реальный privacy-bootstrap.js включён в strict checkJs; WorkerHost и WorkerPlatform связывают полные сервисные контракты с узкими worker-портами. Проверяется совместимость Privacy, Settings, Manager, Orchestrator, Smart Journal и Secure Storage. Типизированы abort-aware migration context и GitHub transport. Classic worker globals пока сохраняются; сборка и manifest не менялись.
- Пять отрицательных compile-only проверок и проверки структурной совместимости потребителей. Исправлен implicit any[] prepared batch в Secure Storage из CI c988742. Локальные проверки не проводились; требуется итоговый CI composition. Далее инвентаризация оставшихся classic scripts и план TS/ESM сборки.

### Этап 3.62a — Инвентаризация и единый граф сборки

- На d09b813: 100 runtime JS и 48 TS-файлов (контракты). Все JS-источники покрыты 14 entry bundles; classic worker использует 4 importScripts, content и UI используют общие globals. Новый scripts/bundle-sources.cjs — единый ordered catalog, build.cjs потребляет его вместо повторения списков. Сохранены runtime filenames, порядок, minifier, manifest и allowlist. Добавлены три теста полноты, отсутствия дублей и порядка entry points.
- Порядок TS/ESM: независимые Core tools → Core integrations → App pure domain и repositories → worker/content composition → UI. Сначала первый изолированный TypeScript-модуль с явным экспортом и compatibility boundary; затем постепенный отказ от classic globals. Нужен воспроизводимый build-time compiler/bundler; не вводить новую dependency без согласования. Content injection остаётся classic-compatible, worker manifest переключается только после отдельного browser gate. Новых runtime зависимостей/permissions нет.
- Исправлен точный Prettier diff Worker Bootstrap из CI d09b813, где typecheck прошёл. Покрытие каталога сверено со списком Git tree (100/100); локальный build, байтовое сравнение dist и Chrome не запускались. Требуется CI. Далее pilot TS/ESM Core Locking.

### Этап 3.62b — Pilot TS/ESM Core Locking

- Реальная реализация и публичная фабрика перенесены в core/platform/tool/locking/index.ts; старые tool.js/index.js удалены. Типовой импорт и явные value exports, один источник реализации. Изолированные очереди и обработка ошибок сохранены.
- scripts/runtime-source.cjs компилирует зарегистрированный TS-модуль в временный каталог зафиксированным TypeScript 5.8.3 (уже используется в typecheck), оборачивает CJS-результат в локальный scope и отдаёт classic binding. Value imports пока запрещены; это переходный адаптер, не универсальный bundler. Build, lease fixtures и VM tests используют один reader. Dist/manifest/permissions не менялись. Новая package dependency не добавлена; сборка теперь требует доступности указанного компилятора через npm exec.
- Исправлен точный Prettier diff bundle-sources.cjs. Visual CI d09b813: Regression fixture anchor changed. Восстановлены буквальные chrome.runtime вызовы при регистрации через типизированный ambient runtime intersection, чтобы не ослаблять release/fixture guard. Compile-only тесты используют явные импорты; добавлена проверка отсутствия утечки CommonJS globals. Изолированный TS-модуль скомпилирован локально TypeScript 5.8.3; полный build/verify и Chrome локально не запускались.
- Требуются CI, проверка runtime и итоговое size сравнение. Далее Core Storage и Messaging после успешного pilot gate.

### Этап 3.62c — Core Storage и Messaging

- Реальные реализации и публичные фабрики перенесены в storage/index.ts и messaging/index.ts; шесть старых JS удалены. Типовые контракты сохранены, compile-only tests используют явные imports. Worker session storage не имеет plaintext fallback; messaging сохраняет this, аргументы, payload и ошибки доставки без retry.
- Runtime-source bridge регистрирует три TS-модуля и сохраняет var для ToolMessaging (повторная инъекция content script). Worker-only ToolLocking/ToolStorage остаются const. Обновлены source graph, VM fixtures, privacy-client/page и lease/manager tests. Добавлен тест повторного исполнения bridge без утечки CommonJS globals. Исправлены два замечания Prettier из CI 9c62cab. Documentation и Visual на 9c62cab прошли; Extension Verify остановился на форматировании. Локальные проверки новой ревизии не проводились; требуется CI.
- Решение переходное: не добавлены зависимости и permissions, value imports пока не поддерживаются bridge. Далее Core Tabs, Scripting и Permissions после проверки CI.

### Этап 3.62d — Core Tabs, Scripting и Permissions

- Реализации и фабрики перенесены в tabs/index.ts, scripting/index.ts, permissions/index.ts. Девять старых JS удалены; generic native types, receiver, original listener/disposal, порядок injection, синхронное начало permissions.request и отсутствие retry сохранены. Core не принимает предметных решений об origin, route и допуске.
- Временный classic bridge регистрирует шесть TS-модулей. Обновлены source graph, worker/popup fixtures и compile-only imports. Исправлен дополнительный Smart Task restart fixture в locks.test.cjs: использует общий reader вместо чтения TS как JS.
- CI 438e997 прошёл typecheck, сборку и дошёл до тестов; ошибка Cannot use import statement outside a module в Smart Task restart fixture исправлена в 12501d6. Локальные проверки нового коммита не проводились; требуется итоговый CI. Permissions и manifest не изменены. Далее Alarms и Clipboard, затем Vault и integrations.

### Этап 3.62e — Core Alarms и Clipboard

- Реализации и фабрики перенесены в alarms/index.ts и clipboard/index.ts. Шесть старых JS удалены; сохранены one-shot alarms, receiver, original listener/disposal, синхронное начало clipboard.writeText и отсутствие retry/fallback. Core не принимает предметных решений о расписании, пользовательском жесте или содержимом clipboard.
- Все восемь Core Tools имеют TypeScript runtime и явные exports; временный classic bridge регистрирует восемь модулей. Обновлены source graph, worker/popup fixtures и compile-only imports. Это завершение переноса исходников Tools, а не устранение classic globals или полноценная ESM-сборка.
- Локальные проверки нового коммита не проводились; требуется итоговый CI. Manifest, permissions и версия не изменены. Далее Vault и integrations, затем переход к явному runtime dependency graph.

### Этап 3.63 — Core Vault

- vault-crypto.ts, vault-keys.ts и secure-storage.ts содержат реальные TypeScript реализации; старые JS удалены. index.ts экспортирует фабрики и публичные типы. Внутренние зависимости остаются injected ports, без скрытых глобальных вызовов между реализациями.
- Сохранены версия ciphertext, Base64, AAD, алгоритмы, non-extractable keys, IndexedDB identity, consent barrier, lock order, CAS, encryption budget и migration hook. Изменён язык реализации, не схема хранения.
- Общий runtime reader используется в unit и browser fixtures. Проверка source graph ограничивает Vault доверенным worker. Classic bridge ещё нужен для существующего bootstrap; публичный barrel предназначен для будущих module consumers, не является отдельным runtime bundle.
- Предыдущий CI: Extension / Visual: in_progress; Extension / Verify: success; Documentation / Verify: success. Локальная сборка, реальные Web Crypto/IndexedDB browser checks и итоговый CI новой ревизии не выполнены. Далее Core GitHub и ChatGPT integrations.

### Этап 3.64a — Core GitHub Integration

- Реальная реализация client.ts и публичный index.ts экспортируют read-only GitHub client и типы. Старый client.js удалён. Сохранены фиксированный origin, closed endpoint set, кодирование сегментов, GET, отсутствие credentials/body/headers, запрет redirect, общий timeout и отсутствие retry.
- Orchestrator verification остаётся в App Domain; Core не знает о задачах и release policy. Compile-only tests используют явный импорт, runtime tests клиента и network/release evidence используют общий reader. Classic bridge сохраняется до перевода потребителей на явные runtime imports.
- Исправлены четыре замечания Prettier Vault из CI c37b559 (typecheck прошёл). Локальные проверки нового коммита не проводились; требуется итоговый CI. Далее ChatGPT Adapter, Composer и Observer.

### Этап 3.64b — Core ChatGPT Integration

- adapter.ts, composer.ts и observer.ts содержат реальные TypeScript реализации; старые JS удалены. index.ts экспортирует фабрики и типы. Сохранены DOM selectors, диагностика, проверка видимых блокировок и ошибок, защита пользовательского черновика, ручные события, throttling и disposal. Предметная политика остаётся в App.
- Classic bridge сохраняет var для трёх content factories. Обновлены VM tests, compile-only imports, source graph и performance comparison: reader выбирается из измеряемой ревизии, старый JS поддерживается. Source graph ограничивает DOM integration content bundle. Исправлен Prettier GitHub barrel.
- Git tree: 0 JS и 29 TS в Core. Это перенос исходников, не завершение ESM-сборки. Локальные проверки нового коммита не проводились; требуется итоговый CI. Далее App Domain и поэтапное устранение classic globals.

### Этап 3.65a — App Domain: Turn и Release Model

- automation/turn.ts и orchestrator/release-model.ts содержат реальные TypeScript реализации с явными экспортами; прежние JS удалены. Сохранены сопоставление маршрута, хода и conversation identity, проверка GitHub repository/workflow/tag, SemVer и overflow guard.
- Runtime reader поддерживает несколько явно зарегистрированных экспортов одного модуля; компилятор использует общий rootDir и согласованные DOM/ES libs. Value imports пока не поддерживаются. Для прежних function globals восстановлен var binding, в том числе globalThis и reinjection; lexical Tool constants сохранены. Это временная совместимость, не окончательная ESM-сборка.
- Исправлена причина Visual CI a0ba830: globalThis.createVaultCrypto is not a function в vault-browser-check. Добавлены тесты globalThis binding, нескольких экспортов и turn identity/reinjection. Исправлен Prettier observer.ts из CI 476202b. Обновлены Orchestrator/GitHub fixtures и compile-only import.
- Предыдущий CI: Extension / Verify: failure; Documentation / Verify: success; Extension / Visual: failure. Новый CI и локальные тесты не подтверждены. Далее Settings/Automation Policy и Session Model, с учётом их общих runtime зависимостей.

### Этап 3.65b — Settings, Automation Policy, Session Model

- Реальные settings.ts, policy.ts, sessions/model.ts и sessions/summary.ts заменяют четыре classic JS. Сохранены DEFAULTS, шаблоны, маркеры, validation, checkpoint predicate, stop priority, route/identity, queue capacity, history statistics и нормализация manager status.
- Policy явно импортирует matchesStop из Settings; Session Model — DEFAULTS, Session Summary — RUN_STATE_LABELS и activeMode. Runtime reader сопоставляет только явно зарегистрированные value imports с getter-портами существующих classic bundles: без повторной инициализации Settings, без браузерного require, с отказом при неизвестном import. Это ограниченный переходный слой, не полноценный ESM bundler.
- Обновлены worker/browser/VM fixtures и compile-only проверки. Добавлена проверка общего Settings module и reinjection. Исправлен Prettier release-model.ts из CI 26d21ca. Предыдущий CI: Extension / Verify: failure; Documentation / Verify: success; Extension / Visual: success. Visual 476202b остановился на проверке сохранённого статуса согласия после рестарта protected Orchestrator; причина не подтверждена, проверки не ослаблены. Локальный checkout недоступен, полный CI нового кода не подтверждён.
- Далее Smart Task Protocol/Prompts/State Machine, затем остальные domain services.

### Этап 3.65c — Smart Task Domain

- protocol.ts, prompts.ts и state-machine.ts заменяют три runtime JS; index.ts экспортирует публичные функции и типы. Явные imports Settings используют существующий ограниченный classic bridge. Сохранены standalone marker/fence validation, DOM structure port, disabled safety statuses, prompt templates, terminal/human-input priority, waiting budgets, retry/clarification budgets и response-loop detection.
- Обновлены Smart Task и status reader fixtures. Добавлены compile-only проверки статуса и nullable continuation prompt, тест reinjection и отсутствия CommonJS globals. Исправлены четыре Prettier diff из CI 25eda80. Предыдущий CI: Extension / Verify: failure; Extension / Visual: in_progress; Documentation / Verify: success. Новый CI и локальные тесты не подтверждены.
- Далее независимые automation runtime services: timers, log, reporter, effect admission; затем остальные runtime/domain services. Classic compatibility bridge сохраняется до полноценной модульной сборки.

### Этап 3.66a — Automation Runtime: Timers, Log, Reporter, Effect Admission

- timers.ts, log.ts, reporter.ts, effect-admission.ts заменяют четыре classic JS. Сохранены независимые таймеры, абсолютный deadline, bounded log и incremental snapshot, дедупликация report и sequence guard, идентичность effect request, timeout и проверка актуальности permit.
- Effect Admission имеет явные overloads для submit/retry, соответствующие существующему контракту; механизм допуска не изменён. Обновлены source graph, runtime reader, unit fixtures и compile-only imports. Classic bridge сохраняется до полноценной модульной сборки.
- Исправлено форматирование parseSmartTaskStatus из CI b27a2bd. Предыдущий CI: Extension / Visual: in_progress; Extension / Verify: failure; Documentation / Verify: in_progress. Новый CI и локальные тесты не подтверждены.
- Далее Submission, Navigation, Technical Recovery и Generation Lifecycle.

### Этап 3.66b — Automation Runtime Services

- submission.ts, navigation.ts, technical-recovery.ts, generation-lifecycle.ts заменяют четыре classic JS. Сохранены управление attempt и composer ownership, проверка current turn и разрешения, lease transfer, canonical route, recovery budget, pending generation и manual evidence.
- Обновлены runtime reader, source graph, unit fixtures и compile-only imports. Сохранены injected ports; classic bridge остаётся до полноценной модульной сборки.
- Исправлено форматирование log.ts из CI b6e968b. Предыдущий CI: Documentation / Verify: in_progress; Extension / Verify: failure; Extension / Visual: in_progress. Новый CI и локальные тесты не подтверждены.
- Далее Run Lifecycle, Manual Interaction и Smart Continuation; затем Controller и композиция.

### Этап 3.66c — Run Lifecycle, Manual Interaction и Smart Continuation

- run-lifecycle.ts, manual-interaction.ts и smart-continuation.ts заменяют три classic JS. Сохранены start/stop/pause/resume, lease и checkpoint transitions, повторная проверка контекста после асинхронных операций, trusted manual events, пользовательский черновик, проверка pending turn и Smart Task decision budgets.
- Run Lifecycle сохраняет generic TStatus и типизированные options; обновлены source graph, reader, unit fixtures и compile-only imports. Classic bridge остаётся до полноценной модульной сборки.
- Исправлено форматирование technical-recovery.ts из CI 7140227. Предыдущий CI: Documentation / Verify: in_progress; Extension / Visual: in_progress; Extension / Verify: failure. Новый CI и локальные тесты не подтверждены.
- Далее Controller Status, Controller Commands и Controller composition.

### Этап 3.66d — Controller Status и Controller Commands

- controller-status.ts и controller-commands.ts заменяют два classic JS. Сохранены раздельные worker snapshot и public status, privacy rejection, проверки RPC sender, route, lease, manual review и restore, асинхронный ответ и порядок обработки команд.
- Обновлены source graph, reader, unit fixtures и compile-only imports. Исправлен Prettier import в manual-interaction.ts. Предыдущий CI: Extension / Visual: in_progress; Extension / Verify: failure; Documentation / Verify: success; typecheck предыдущей ревизии success, Verify остановился на Prettier. Новый CI и локальные тесты не подтверждены.
- Controller entry остаётся JS до переноса четырёх зависимостей: Privacy Client, Smart Journal, Smart Attempt, Orchestrator Bridge. Далее их миграция и явная композиция Controller. Classic bridge остаётся временным.

### Этап 3.66e — Privacy Client, Smart Journal и Smart Attempt

- privacy-client.ts, smart-journal.ts и smart-attempt.ts заменяют три classic JS. Сохранены привязка документа к admitted revision, необратимый halt, journal request tuples, canonical route predicate, checkpoint clearing и проверка актуальности attempt после RPC.
- Privacy Client явно импортирует ToolMessaging из Core; временный classic bridge сопоставляет этот импорт с существующим shared binding. Сохранены injected ports Smart Journal и Smart Attempt. Обновлены content/privacy-page source graph, reader, unit fixtures и compile-only imports.
- Предыдущий CI: Extension / Verify: in_progress; Extension / Visual: in_progress; Documentation / Verify: success. TypeScript contracts a88ec71 прошли. Новый CI и локальные тесты не подтверждены.
- Далее Orchestrator Bridge и Controller Composition. Classic bridge остаётся временным до полноценной модульной сборки.

### Этап 3.66f — Orchestrator Bridge и Controller Composition

- orchestrator-bridge.ts сохраняет shared draft lease, проверку sender/route/consent, подготовку черновика, одноразовую отправку, подтверждение и stable response, cancellation и cleanup. Обновлены unit fixture и compile-only imports.
- controller.ts использует явные imports Core ChatGPT, Privacy, Settings, Smart Task, runtime services и models. Сохранены narrow Chrome ports, singleton guard, порядок инициализации и подписок. Runtime reader поддерживает side-effect entry без нового глобального экспорта; зарегистрированные imports временно связываются с classic globals. Source graph test проверяет, что точка входа последняя в content.js и отсутствует в остальных bundles.
- Git tree: automation/runtime — 0 JS, 30 TS (включая типы); src — 43 JS и 94 TS. Это завершение переноса исходников content runtime, а не полноценной ESM-сборки.
- Предыдущий CI: Extension / Visual: cancelled; Documentation / Verify: success; Extension / Verify: cancelled. TypeScript contracts 474baee прошли, полный Verify/Visual отменены при обновлении ветки. CI новой ревизии и локальные тесты не подтверждены.
- Далее Session Manager: Profile, Chat Runtime, Session State/Service, Queue и Manager Composition; затем остальные worker services и UI. Полноценная модульная сборка остаётся отдельной задачей.

### Этап 3.67a — Profile, Chat Runtime и Session State

- profile/service.ts, chat/runtime/service.ts, chat/runtime/content-script.ts, sessions/repository/session-state.ts и sessions/service.ts заменяют пять classic JS. Сохранены profile limits, route validation, temporary profile promotion, controller command tuples, порядок settings/content injection, snapshot revision, stale report rejection и history limits.
- Добавлены явные импорты Settings, Session Model, Session Summary и Core Scripting. Runtime reader связывает их с существующими classic bindings. Обновлены source graph, manager/popup/unit fixtures и compile-only imports. Новых зависимостей нет.
- Предыдущий CI: Extension / Verify: in_progress; Extension / Visual: in_progress; Documentation / Verify: success. TypeScript contracts 08d6ece прошли; полный Verify новой ревизии и локальные тесты не подтверждены.
- Далее Queue Scheduler, Queue Execution, Manager Storage/Commands/Lifecycle и Composition. Classic bridge остаётся временным до полноценной модульной сборки.

### Этап 3.67b — Queue Scheduler и Queue Execution

- queue-scheduler.ts и queue-execution.ts заменяют два classic JS. Сохранены FIFO, concurrency/stagger, дедупликация по session key, лимит очереди, timer/alarm scheduling, удаление записи до START, permission/route/admission revalidation и uncertain start status.
- Явные imports Session Model; обновлены runtime reader, source graph, unit fixtures и compile-only imports. Classic bridge остаётся временным. Новых зависимостей нет.
- TypeScript contracts 1c36f9d прошли. Полный Verify/Visual нового кода и локальные тесты не подтверждены.
- Далее Manager Storage, Commands, Lifecycle и Composition.

### Этап 3.67c — Manager Lifecycle

- lifecycle.ts заменяет classic JS с явными imports Session Model/Summary. Сохранены stop barrier, drain/reset, последовательная обработка, cleanup, подтверждение STOP. Обновлены source graph, reader, fixtures и compile-only imports.
- Все три CI проверки на b7965c6 прошли. CI 477aafb на момент проверки выполнялся.

### Этап 3.67d — Manager Storage

- manager-storage.ts заменяет classic JS. Сохранены ключи и формат Vault, bounds, migration markers, проверки admission/lifecycle, lock, порядок записи и sender checks. Обновлены source graph, reader, unit/browser fixtures и compile-only imports. Classic bridge остаётся временным; новых зависимостей нет.
- Локальные проверки не запускались; полный CI новой ревизии требуется подтвердить. Далее Manager Commands и Composition.

### Этап 3.67e — Manager Commands

- manager-commands.ts заменяет classic JS с явным импортом Session Model и типизированным RPC. Сохранены admission, LIST, управление профилями и очередью, PAUSE/RESUME/STOP, ограничение журнала и обработка неподтверждённых команд. Обновлены source graph, reader, fixtures и compile-only imports.
- TypeScript contracts 94f0648 прошли; Extension / Verify остановился на Prettier manager-storage.ts. Исправлен точный diff. Новый CI и локальные тесты не подтверждены.
- Далее Manager Composition. Classic bridge остаётся временным до полноценной модульной сборки.

### Этап 3.67f — Manager Composition

- manager.ts заменяет classic JS с явными imports Core Tools, Session Model и domain services. Сохранены независимый serial executor, bootstrap host, sender checks, admission, drain/reset и порядок регистрации listener. Worker entry остаётся последним в background.js без нового classic global export.
- Обновлены source graph, reader, integration fixture и tsconfig. Добавлена проверка worker-only side-effect entry. Миграция исходников Session Manager завершена; worker bootstrap и lease runtime ещё не переведены. Classic bridge остаётся временным до полноценной модульной сборки.
- CI e337520 на момент проверки выполнялся. Локальные тесты и новый полный CI не подтверждены. Далее worker lease/privacy services и защищённые репозитории.

### Этап 3.68a — Lease Context и Lease RPC

- lease-context.ts и lease-rpc.ts заменяют classic JS. Явные imports Core Tools, Session Model и Lease Context; один serial executor, session key locks, liveness probe, capacity, sender/token/consent checks, owner cleanup и отсутствие replay сохранены.
- Обновлены shared worker/Vault runtime list, reader, fixtures и compile-only imports. Добавлена проверка worker-only source graph. Classic privacy stop-state остаётся общим mutable binding до следующего этапа; временный bridge не заменяет модульную сборку.
- Локальные тесты и новый полный CI не подтверждены. Далее Smart Journal RPC и Privacy Runtime.

### Этап 3.68b — Smart Journal RPC

- journal-rpc.ts заменяет classic JS с явными imports Session Model, Lease Context и Settings. Сохранены общий serial executor, sender/route/token/consent checks, reserve/confirm/review, checkpoint take/clear, защита от replay, bounded journal и ограниченный Popup view. Legacy preview и Vault cutover не изменены.
- Обновлены shared worker/Vault runtime list, reader, fixtures и compile-only imports. Добавлена проверка worker-only source graph. Classic stop-state сохраняется до миграции Privacy Runtime. Локальные тесты и новый полный CI не подтверждены.
- Далее Privacy Runtime.

### Этап 3.68c — Privacy Stop State и Shutdown

- stop-state.ts владеет общим закрытым состоянием stopping/confirmed; lease-rpc.ts и journal-rpc.ts используют явный импорт одного экземпляра, shutdown.ts управляет переходами. Сохранены stop barrier, повторные попытки, acknowledgement, owner lease release, Orchestrator idle и reset только после подтверждения.
- Обновлены shared worker/Vault runtime list, reader, fixtures и compile-only imports. Добавлены assertions общего состояния до/после stop/reset и worker-only source graph. Исправлен Prettier diff runtime-source.cjs из CI 0118573; TypeScript contracts предыдущей ревизии прошли. Новые локальные и полные CI проверки не подтверждены.
- Далее Consent Repository, Privacy Lifecycle, Admission и Bridge. Classic bridge остаётся временным.

### Этап 3.68d — Consent Repository и Privacy Lifecycle

- privacy-consent.ts и privacy-lifecycle.ts заменяют classic JS с явными типами состояния, решений и stop marker. Сохранены версия политики, ревизии, readback verification, lock order, fail-closed admission, persist-before-drain, recovery и reset. Ключи хранения и формат consent не меняются.
- Обновлены source graph, reader, unit/browser fixtures и compile-only imports. Исправлены Prettier замечания shutdown.ts и lease-rpc.ts из CI 998fc9f; TypeScript contracts предыдущей ревизии прошли. Новые локальные и полные CI проверки не подтверждены.
- Далее Privacy Admission и Privacy Bridge.

### Этап 3.68e — Privacy Admission и Privacy Bridge

- privacy-admission.ts и privacy-bridge.ts заменяют classic JS. Сохранены persistent admission, revision checks, fail-closed behavior, top-level sender checks, scope of trusted pages и decision/recovery validation. Production policy и preview default не меняются.
- Обновлены source graph, reader, unit/browser fixtures и compile-only imports. Исправлен Prettier diff privacy-consent.test.cjs из CI f40d2d7; TypeScript contracts предыдущей ревизии прошли. Новые локальные и полные CI проверки не подтверждены.
- Миграция исходников Privacy Domain завершена; worker bootstrap и UI остаются отдельными этапами. Далее Protected Repositories.

### Этап 3.69a — Settings Access и Settings Migration

- settings-access.ts и settings-migration.ts заменяют classic JS. Явные imports Settings и типизированные ports. Сохранены preview restriction, Vault cutover, migration markers, CAS revision, readback verification, lock order, sender checks и content-free change signal.
- Обновлены source graph, reader, unit/browser fixtures и compile-only imports. Исправлен Prettier diff privacy-bridge.ts, privacy-admission.ts и privacy-bridge.test.cjs из CI 0cf1978; TypeScript contracts предыдущей ревизии прошли. Новые локальные и полные CI проверки не подтверждены.
- Далее Smart Journal Storage и Orchestrator repositories.

### Этап 3.69b — Smart Journal Storage

- smart-journal-storage.ts заменяет classic JS с явными типами storage options, journal record/data, Vault port и CAS update. Сохранены ключи, schema version, проверка записей, checkpoint unknown, limit 200, consent checks, staging/readback, cutover markers, lock order и отказ от plaintext fallback.
- Обновлены source graph, reader, unit/browser fixtures и compile-only imports. Исправлен Prettier diff settings-migration.ts из CI c8f4f97; TypeScript contracts предыдущей ревизии прошли. Новые локальные и полные CI проверки не подтверждены.
- Далее Orchestrator Records и Legacy Source.

### Этап 3.69c — Orchestrator Records и Legacy Source

- orchestrator-records.ts и orchestrator-legacy-source.ts заменяют classic JS. Типизированы generics транзакций, кеш записей, root/generation, IDB source ports, page proof и hash callbacks. Сохранены CAS batch, закрытие транзакций, schema version 3, keepalive, paging и atomic cleanup receipts.
- Обновлены source graph, reader, unit/browser fixtures и compile-only imports. Исправлен Prettier diff smart-journal-storage.ts и runtime-source.cjs из CI 70dadc9; TypeScript contracts предыдущей ревизии прошли. Новые локальные и полные CI проверки не подтверждены.
- Далее Orchestrator Migration и Migration Checkpoint.

### Этап 3.69d — Orchestrator Legacy Migration

- orchestrator-migration.ts заменяет classic JS с явными типами manifest, row hash, page scan, copy callback и CAS batch. Сохранены версия manifest 2, staging, fingerprint, проверка отношений и cleanup receipt. Формат защищённых данных и порядок блокировок не меняются.
- Обновлены source graph, reader, unit/browser fixtures и compile-only imports. CI предыдущей ревизии на момент подготовки выполнялся; новые локальные и полные CI проверки не подтверждены.
- Migration Checkpoint (v3, 570 строк) выделен в отдельный следующий этап для сохранения границ проверки.

### Этап 3.69e — Orchestrator Migration Checkpoint

- orchestrator-migration-checkpoint.ts заменяет classic JS. Типизированы MigrationPosition, PageProof, VerificationCheckpoint, MigrationCompletion, MigrationBucket, CAS changes и generic vault action. Сохранены версия 3, copy/verify/cleanup phases, проверка hash proof, generation/count limits, atomic receipts, write capacity и root publication. Схема и порядок блокировок не меняются.
- Обновлены source graph, reader, unit/browser fixtures и compile-only imports. Локальные и полные CI проверки новой ревизии не подтверждены.
- Далее Migration Coordinator и Orchestrator Access.

### Этап 3.69f — Migration Coordinator и Orchestrator Access

- orchestrator-migration-coordinator.ts и orchestrator-access.ts заменяют classic JS. Типизированы MigrationStatus, operation allowlist, validators, RepositoryCall, pending abort controllers и RPC reply. Сохранены v2/v3 protocol selection, one durable advance, consent checks, bounded concurrency, stop/reset, sender validation и error codes.
- Обновлены source graph, reader, unit/browser fixtures и compile-only imports. Исправлен Prettier diff checkpoint из CI 2d3ca1c; TypeScript contracts предыдущей ревизии прошли. Новые локальные и полные CI проверки не подтверждены.
- Исходники Protected Repositories перенесены; далее Worker Bootstrap. Classic bridge остаётся временным.

### Этап 3.70 — Worker Bootstrap

- privacy-bootstrap.ts заменяет classic JS. Явные imports Privacy, Vault public API, Settings, Manager Storage, Smart Journal и Orchestrator migration/access; native WorkerPlatform и WorkerHost остаются typed composition boundary. Сохранены strict policy, consent admission, порядок регистрации RPC и deferred shutdown/reset. Protected Orchestrator business repository пока подключён через узкий classic port.
- Обновлены source graph, reader, release privacy guard, compile-only configuration и worker-only regression. Исправлен точный Prettier diff Access/Coordinator из CI 0936bb3. Локальные и полные CI проверки новой ревизии не подтверждены.
- Исходники Worker Services перенесены. Далее Orchestrator business/model и оставшиеся UI/classic entrypoints; затем полноценная модульная сборка.

### Этап 3.71 — Orchestrator Model

- model.ts заменяет classic JS с явным import release-model, typed workflow, transitions, task envelope, context artifacts и generic task/tab selectors. Сохранены workflow validation, exact revision approval, SemVer checks, recovery, session rotation, limits и prompt/report protocol. Classic bindings пока сохраняют прежние имена для UI и business repository.
- Обновлены source graph, reader, unit fixtures и compile-only imports; добавлена проверка порядка shared model bundle. Применён точный Prettier diff bootstrap из CI ec2c2fa. Локальные и полные CI проверки новой ревизии не подтверждены.
- Далее GitHub Verification, Orchestrator Business API и Repository.

### Этап 3.72 — GitHub Verification

- github-verification.ts заменяет classic JS с явными imports публичного Core GitHub API и Release Model. Экспортируются только baseline, preflight и release verification; вспомогательные функции остаются внутренними. Сохранены read-only transport, runtime validation untrusted JSON, exact approved SHA, tag proof, publication timestamp и CI evidence.
- Обновлены source graph, reader, network-boundary/release fixtures и compile-only imports. Добавлена проверка порядка shared client и verification. Применён точный Prettier diff Orchestrator Model из CI 3f8fe27. Локальные и полные CI проверки новой ревизии не подтверждены.
- Далее Orchestrator Business API и Repository.

### Этап 3.73 — Orchestrator Business API

- business-api.ts заменяет classic JS с явными imports Model и GitHub Verification, typed read/write transactions, task summaries и verification attempts. Сохранены CAS project version, queue pause/resume, auto-turn claims, external verification rechecks, recovery, cancellation и task/project removal. Storage adapters пока остаются отдельным classic слоем.
- Обновлены source graph, reader, protected repository fixtures и compile-only imports. Добавлена проверка порядка verification/business/storage в bundle. Локальные и полные CI проверки новой ревизии не подтверждены.
- Далее Orchestrator Repository и устранение последней classic зависимости Worker Bootstrap.

### Этап 3.74 — Orchestrator Repository

- orchestrator.ts заменяет classic JS с явным import Business API, typed IDB requests/transactions, repository ports и protected storage adapter. Сохранены IndexedDB schema, atomic transaction lifecycle, project/task directory checks, authorization before/after, summary maintenance и прежняя compatibility boundary для persisted records. Worker Bootstrap импортирует protectedOrchestratorStoreApi напрямую, без локального ambient declaration.
- Обновлены source graph, reader, fixtures и compile-only imports, добавлена проверка shared store bundle. Исправлен точный Prettier diff Business API из CI 4c96864. Локальные и полные CI проверки новой ревизии не подтверждены.
- Далее UI и оставшиеся classic entrypoints. Временный classic bridge остаётся до модульной сборки.

### Этап 3.75 — UI Infrastructure

- theme.ts, privacy/page-gate.ts и orchestrator/migration-runner.ts заменяют classic JS. Типизированы notice state, DOM controls, PrivacyPage, RPC reply compatibility boundary и MigrationRunnerOptions. Сохранены theme fallback, notice history/deduplication, native validation presentation, page inert/halt, revision pinning, serialized migration и explicit retry. Внешний вид и HTML/CSS не изменены.
- Обновлены source graph, reader, fixtures и contracts; добавлена проверка UI bundle boundaries. Исправлен Prettier diff repository из CI 4cca20f. Локальные и полные CI проверки новой ревизии не подтверждены.
- Далее основные UI entrypoints. Classic bridge остаётся временным.

### Этап 3.76 — Privacy Page и Popup View

- privacy.ts и popup/view.ts заменяют classic JS. Типизированы consent RPC и DOM bindings, PopupStatus, параметры отображения, лог и render API. Popup View явно импортирует Settings/Smart Prompts. Сохранены обработка consent/recovery, busy/pending semantics, отображение состояний и параметров, журнал, фильтрация и ограничения. HTML/CSS не изменены.
- Обновлены source graph, reader, fixtures и compile-only contracts; добавлена проверка отдельных entry boundaries. Исправлены замечания Prettier предыдущей ревизии 3de44e6. Локальные и полные CI проверки новой ревизии не подтверждены.
- Остались Popup, Options, Dashboard, Orchestrator. Classic bridge временно сохраняется.

### Этап 3.77 — Popup Entry

- popup.ts заменяет classic JS с явными imports Settings, Sessions, Smart Prompts, Chat Runtime, Privacy Page, Theme и View. Типизированы DOM selectors, profile/preset state, RPC candidate, journal projection, draft settings и storage changes. Сохранены requestVersion, stale response protection, busy/updating guards, route checks, consent revision, explicit review/restore и polling cadence. HTML/CSS не изменены.
- Исправлены TS2322/TS2367 в Popup View и Prettier diff Privacy Page из CI d698227. Восстановлены exports showFieldError/uiFieldError для оставшихся UI consumers. Обновлены source graph, reader, fixtures и contracts. Локальные и полные CI проверки новой ревизии не подтверждены.
- Далее Options, Dashboard, Orchestrator. Classic bridge остаётся временным.

### Этап 3.78 — Options Entry

- options.ts заменяет classic JS с явными imports Settings, Smart Prompts, Privacy Page и Theme. Типизированы named form controls, настройки, CAS revision, native validation, section navigation. Сохранены radio theme, draft preview, disabled markers, explicit save/reset и privacy checks. HTML/CSS не изменены.
- Исправлены три ошибки TypeScript Popup из CI cae3d6e: динамические DOM selectors и strategy/missing policy values; применён точный Prettier diff. Обновлены source graph, reader, contracts и bundle regression. Новые локальные и полные CI проверки не подтверждены.
- Далее Dashboard и Orchestrator; classic bridge пока сохраняется.

### Этап 3.79 — Dashboard Entry

- dashboard.ts заменяет classic JS с явными imports Permissions, Sessions, Settings, Smart Prompts, Privacy Page и Theme. Типизированы ManagerListResult, card registry, selection, DOM controls, command results и storage changes. Сохранены revision guard, refresh coalescing, focus restoration, queue controls, profile editor, history, notifications и consent checks. HTML/CSS не изменены.
- TypeScript contracts предыдущей ревизии 32d8baa прошли; исправлен Prettier diff Options. Обновлены source graph, reader, contracts и bundle regression. Локальные и полные CI проверки новой ревизии не подтверждены.
- Далее последний JS entrypoint Orchestrator. Classic bridge пока сохраняется.

### Этап 3.80 — Orchestrator Entry

- orchestrator.ts заменяет последний classic JS исходник с явными imports Model, Business API, Repository, Permissions, Clipboard, Chat Runtime, Privacy Page, Theme и Migration Runner. Типизированы draft workflow, UI controls, selected project/task, migration transport, native tab/port boundaries и access operation names. Сохранены consent/revision guards, workflow editing, explicit membership, auto-turn claim/finish, native locks, cancellation, verification и local preview isolation. HTML/CSS не изменены.
- Обновлены source graph, reader, contracts и regression: все runtime sources теперь .ts. Исправлены замечания Prettier Dashboard из CI e13ad2f. Полные проверки новой ревизии не подтверждены.
- Далее полноценная модульная сборка и удаление classic bridge; отсутствие JS исходников не означает завершённую архитектурную миграцию.

### Этап 3.81a — Module graph candidate

- Добавлены composition roots setup/worker/index.ts и setup/content/index.ts. Worker сохраняет порядок privacy bootstrap → journal/lease RPC → shutdown → manager; content controller сохраняет прежний reinjection guard. Пять UI entrypoints используют собственные графы импортов.
- Добавлен check:module-graph: семь независимых browser IIFE bundles, esbuild@0.25.12 через pinned npm exec, без внешних imports/chunks, с проверкой покрытия runtime sources и синтаксиса. Временный output удаляется; production dist, manifest, HTML и инъекция пока прежние. Проверка добавлена в Extension / Verify.
- Исправлены TS2352 в Orchestrator workerStore через типизированные методы всех 18 access operations и точный Prettier diff CI f56dcc6. Исправлен release privacy guard: typed bootstrap использует platform.runtime, не chrome.runtime; остальные требования политики не ослаблены.
- Локальный npm registry недоступен (EAI_AGAIN); lockfile для новой зависимости не генерировался. CI должен подтвердить candidate graph. Далее закрепить bundler dependency, проверить runtime parity/size, переключить production build и убрать classic bridge.

### Этап 3.81b — Isolated module package

- CI ca8ce5e подтвердил TypeScript contracts и candidate module graph. Семь browser IIFE entrypoints собираются без external imports/chunks; все прежние runtime sources входят в граф.
- build:module-candidate создаёт отдельный artifacts/module-candidate: семь JS bundles, пять HTML pages, CSS, icons и неизменный MV3 manifest. Shared script tags удаляются только при формировании кандидата, остальные HTML/CSS semantics сохранены. Compile-time flag переключает инъекцию на один self-contained content.js только в esbuild; classic production сохраняет settings.js → content.js.
- Проверяются точный набор из 19 файлов, ресурсы HTML, исходная конфигурация privacy, minified policy и прежние budgets unpacked/ZIP. CI собирает candidate ZIP без публикации или замены production dist. Добавлены positive/negative tests для script rewriting и package boundary.
- esbuild пока pinned npm exec, lockfile не обновлялся. Browser/runtime parity кандидата, ZIP audit и завершение полного CI ещё требуют подтверждения. Далее закрепить bundler dependency и адаптировать browser fixtures к модульному пакету перед production switch.

### Этап 3.81c — Module candidate browser gates

- CI 1689937 подтвердил TypeScript contracts и сборку семи entrypoints (91 input, 501137 bytes JS), но остановился на Privacy HTML script defer. Обработчик теперь принимает только известные локальные scripts с optional defer, сохраняет entry attributes и не ослабляет проверку inline/remote scripts. Применён точный Prettier diff.
- Visual CI ca8ce5e упал на вызове private popup update(). Fixture теперь ожидает реальный polling и DOM transition; production test hook не добавлен. Disposable draft privacy fixture использует точный policy URL вместо minifier-dependent identifiers; добавлен regression test.
- В Visual CI добавлен strict privacy cutover для отдельного module-candidate: новый Chrome profile, действующая политика без подмены, decline/accept, migration, revoke/reaccept, stale revision и plaintext fallback rejection. Production dist не заменяется.
- Full candidate package и browser checks ещё не подтверждены; часть legacy browser fixtures по-прежнему зависит от classic globals. Lockfile не обновлялся. Далее проверить CI и перенести оставшиеся fixtures, затем переключить production build.

### Этап 3.81d — Native module browser fixtures

- CI ca33b70 подтвердил module package: 7 JS entrypoints, 91 input, 19 package files, 681115 bytes unpacked и 186911 bytes ZIP. Privacy configuration и budgets прошли; полный Verify остановился на Prettier, применён точный diff.
- Добавлены test-only composition roots в tests/browser: Orchestrator UI и diagnostics используют один граф и shared module identity, composer доступен только в fixture. Production entries и package allowlist не расширяются. Native candidate checks используют отдельную disposable copy и проверяют прежние UI/repository/transport/Smart Task/protected scenarios. Content injection выбирается по layout установленного fixture.
- В Visual CI добавлен native candidate gate после strict cutover. Production dist не переключён. Локальный npm registry повторно проверен: EAI_AGAIN, lockfile не генерировался. Новый CI и browser parity ещё не подтверждены. Далее адаптировать file-based visual fixtures и закрепить bundler dependency.

### Этап 3.81e — File-based module visual fixtures

- CI 3f77511 повторно подтвердил TypeScript contracts и module package (19 files, 681115 bytes unpacked, 186911 bytes ZIP); полный Verify остановился на форматировании native-popup-check.cjs, исправлен точный diff.
- Visual harness поддерживает --module-candidate и отдельный artifacts/module-visual. Test-only composition roots visual-data, visual-popup и visual-dashboard обеспечивают прежние synthetic RPC fixtures, render-only popup и shared notice identity. Smart Popup и Options используют настоящие candidate entries; Dashboard test composition импортирует тот же production UI. Тестовые globals не входят в package allowlist. Performance fixture использует правильный source root независимо от выходного каталога.
- Visual CI запускает отдельный candidate visual pass и загружает его screenshots/logs отдельно. Сохранены существующие assertions и baseline classic pass. Добавлены проверки изоляции test-only entries.
- Production dist и lockfile не изменены. Полный Verify/Visual нового commit и browser parity ещё не подтверждены. Далее закрепить esbuild dependency и подготовить production switch после подтверждения браузерных gates.

### Этап 3.81f — Dependency lock resolution

- CI a3b8814 снова подтвердил contracts и module package (19 файлов, 681115 bytes unpacked, 186911 bytes ZIP). Исправлено единственное замечание Prettier в visual-check.cjs.
- Локальная среда Node 22.16.0/npm 10.9.2 не разрешает registry.npmjs.org (DNS); cache esbuild отсутствует. Добавлена временная read-only CI job Resolve esbuild lockfile, только для PR #23 из исходной ветки этого репозитория. Она копирует текущие package/lock в RUNNER_TEMP, генерирует точную devDependency esbuild@0.25.12 средствами npm, выполняет npm ci и transform smoke, публикует только diff и generated manifests для review. Не изменяет checkout, не пушит файлы и не публикует extension.
- Следующий шаг: проверить результат job, применить npm-generated diff к текущим package/lock, перевести оба сборщика с npm exec на локальный esbuild, удалить временную job. Полный Verify и Visual ещё не подтверждены. Production dist не переключён.

### Этап 3.81g — Pinned local bundler

- Job Resolve esbuild lockfile в CI 65a4471 завершилась успешно: npm-generated manifest/lock, npm ci и ESBUILD_LOCK_SMOKE_OK. Применён точный diff из job 151285480211; все прежние dependency records сохранены. Добавлены esbuild@0.25.12 и его 26 optional platform packages с registry integrity metadata.
- scripts/module-bundler.cjs объединяет настройки browser IIFE build для candidate graph и test-only fixtures через локальный esbuild.buildSync, без npm exec/download при сборке. Добавлены regression tests exact pin и реального fixture build. Временная CI job удалена.
- TypeScript contracts и candidate package предыдущего commit прошли. Проверки новой ревизии (npm ci, bundle parity, полный Verify/Visual) пока не подтверждены. Production dist остаётся classic до browser gates; далее production switch и cleanup.

### Этап 3.81h — Independent module browser gates

- CI 0c3951e: npm ci с закреплённым esbuild, TypeScript contracts и module candidate package прошли. Полный Verify ещё выполняется. Предыдущие Visual runs отменялись новыми commits до окончания slow classic build.
- Extension / Visual сохраняет существующую classic regression job и baseline comparison. Module candidate privacy, file-based visual и native browser checks вынесены в независимую matrix job (fail-fast: false), каждая устанавливает lockfile и собирает candidate напрямую. Артефакты визуальных проверок разделены по scenario; старые screenshot/store gates сохранены. Отсутствует зависимость candidate checks от classic build.
- npm run check -- --module-candidate использует тот же verifier для version/manifest/permissions/icons/HTML/JS, с точной module allowlist и release privacy guard. Добавлено в Verify и module browser jobs. Default npm run check и production dist по-прежнему classic.
- Browser parity ещё не подтверждён; production switch не выполнен. Для следующего шага необходимо получить результаты независимых candidate jobs и исправить выявленные регрессии, не отменяя проверку бессодержательными commits.

### Этапы 3.81i–3.82 — Production module switch

- CI e554488: module visual/native/privacy прошли; classic Verify и Vault fixture обнаружили устаревшие пути JS. Исправлено в b15b892, на котором все workflow прошли, включая 527/527 unit tests, Vault restart и ZIP audit.
- В a304c98 production dist переключён на тот же esbuild packager, что и candidate: семь автономных runtime-entrypoints, 19 файлов, прежний manifest и бюджеты. Classic baseline временно остаётся отдельной командой; VM harness больше не читает старый dist/settings.js.
- CI production switch необходимо подтвердить отдельно, прежде чем удалять classic baseline и мигрировать оставшиеся VM fixtures.

### Этап 3.83 — Границы модульного графа

- Metafile проверяет реальные runtime-импорты: Core не импортирует App, Vault входит только в worker, DOM-интеграция ChatGPT только в content. Добавлены отрицательные тесты трёх нарушений и положительный сценарий.
- Проверка покрытия прежнего classic-каталога временно сохранена. Следующий шаг — удалить standalone classic builder после полного production gate, затем перевести тестовые fixtures на модульные imports и убрать transitional reader.

### Этап 3.84 — Удаление standalone classic builder

- Исходные Popup, Options, Dashboard и Orchestrator HTML подключают только собственные entrypoints; Privacy уже имела один deferred entry. Packager копирует HTML без преобразований и отвергает лишние скрипты, включая прежние shared scripts. Проверка готового HTML дополнительно сравнивает его с исходником.
- Удалён временный build-classic.cjs. Исторический visual baseline 4.0.0 остаётся независимым worktree; classic VM reader, catalog и тестовые fixtures пока сохранены. Обновлены регрессии, CLI и документация размера пакета.
- Полный gate нового изменения требуется до удаления оставшегося classic test adapter.


### Этап 3.97 — Удаление переходного classic source graph

- Runtime coverage определяется обнаружением TypeScript-исходников и сверкой с esbuild metafile; type-контракты остаются в tsc. Проверки владения entrypoints, worker-only RPC/stop state, content controller, Popup View, Migration Runner и явных dependency edges выполняются на настоящем графе.
- Удалены runtime-source.cjs, bundle-sources.cjs, lease-runtime-sources.cjs и тесты прежнего classic-каталога. Сценарии регистрации worker и реальные browser/VM fixtures сохраняются. Production entrypoints, manifest, permissions и версия неизменны.
- Подготовленный этап требует полного CI, включая Vault browser и performance comparison; далее удаление неиспользуемого uglify-js и compatibility cleanup.

### Этап 3.98 — Очистка зависимостей и compile-time compatibility

- Исправлен точный Prettier diff из CI этапа 3.97. Удалены uglify-js из manifest/lockfile и classic JS globals из ESLint. Инъекция всегда использует автономный content.js; флаг __CHATFORGE_MODULE_BUILD__ и его определения в сборщиках удалены.
- Исторический baseline остаётся независимым от production. Новые зависимости не добавлены; версия, manifest и разрешения не изменены. Требуется полный CI, включая браузерные проверки и npm ci.

### Этап 3.99 — Аудит TypeScript/ESM foundation

- Extension / Verify ревизии ee5b272: 511/511 тестов, 91 входной runtime-модуль, семь JS entrypoints, 19 файлов в dist, 681055 байт распакованного пакета и 186894 байта ZIP. CWS ZIP audit пройден; лимиты неизменны. Уменьшение числа тестов связано с удалением assertions classic-каталога и заменой их проверками фактического графа.
- Актуализированы ссылки на TypeScript-исходники, описание сборки и границ, команды CLI, сведения об активной Privacy policy 1.0 и skill checklist. Production-код, права, версия и данные не изменены.
- На момент фиксации результата Visual и Documentation CI ещё не подтверждены. Проверка в отдельном реальном авторизованном чате ChatGPT не проводилась. Этапы Vue/Pinia и Vite не считаются выполненными.

### Этап 4.1 — Изолированный Vite MV3 prototype

- Подтверждён полный CI e0b0499 для TypeScript/esbuild foundation. Подготовлен независимый prototype в apps/extension/prototypes/vite: Vite 7.3.8 собирает семь прежних entrypoints, проверяет реальный граф Rollup, сохраняет manifest/resources и не меняет dist.
- Отдельный workflow проверяет размер, ZIP audit, strict privacy и native browser regressions. Production dependencies и workflow публикации не меняются. Локальный npm registry недоступен (EAI_AGAIN); probe lockfile должен быть получен из CI и закреплён после проверки. Новый CI не подтверждён.
- Vue/Pinia и перенос UI начнутся после проверки прототипа; переход production на Vite пока не выполнен.

### Этап 4.1a — Измерения Vite и исправление аудита ZIP

- Vite Probe 49187610055 успешно собрал 91 runtime-модуль, семь entrypoints и 19 файлов; production baseline не изменился. Размер probe — 569142 байта (production 681055), ZIP — 182655 байт (production 186894). Лимиты соблюдены.
- ZIP audit остановился на сравнении background.js прототипа с production dist. Добавлен отдельный адаптер к существующему строгому audit() с фиксированным путём probe package, без изменений release CLI. Browser steps ещё не выполнялись.
- Workflow фиксирует содержимое разрешённого lockfile для последующей сверки и использует npm ci; при наличии committed lockfile повторное разрешение не выполняется.

### Этап 4.1b — Воспроизводимая установка Vite probe

- Из полного индексированного CI-лога job 151315571531 восстановлен package-lock.json (1120 строк), проверены корневые зависимости, Vite 7.3.8, registry origin и integrity всех зависимостей. Workflow теперь использует только npm ci для probe.
- Повторный probe прошёл сборку и строгий ZIP audit; privacy cutover подтвердил decline/accept/migration/revoke/reaccept. Native browser suite на момент подготовки lockfile ещё не подтверждён полностью. Production dependencies не изменены.

### Этап 4.2a — Privacy presenter для UI migration

- Выделен page-local Consent Presenter: состояние RPC, busy/pending, ревизия решения, политика, projection кнопок и ошибки. Vanilla Privacy сохраняет HTML/CSS, DOM IDs и протокол; будущий Vue adapter может использовать тот же presenter без дублирования логики.
- Добавлены четыре регрессии: привязка решения к ревизии, запрет acceptance без активной HTTPS policy, coalescing и отсутствие повторной отправки решения после ошибки. Production Vue/Pinia не подключены. Новый этап требует проверки TypeScript, unit и browser CI.

### Этап 4.2b — Vue Privacy prototype

- Исправлен точный Prettier diff Consent Presenter. Подготовлен независимый Vue/Pinia SFC prototype: исходный presenter остаётся владельцем RPC и состояния, Pinia проецирует view, HTML/CSS/IDs сохраняются в тестовой копии. Версии Vue/Pinia/plugin-vue взяты из Blind, Vite 7.3.8 из подтверждённого probe.
- Отдельный workflow проверяет изоляцию, CSP/static ZIP и прежние Privacy Cutover/Native Popup regressions. Production dependencies, manifest, permissions и версия не меняются. Lockfile и новый CI ещё не подтверждены.

### Этап 4.2c — Vue probe lock и диагностика монтирования

- Vite/Vue build 49188634466 сформировал 19 файлов, 852645 байт (+171241 к baseline), ZIP audit успешен. Browser cutover остановился на первом статусе Privacy (timeout 30s); причина пока не подтверждена. Native suite не достигнут.
- Восстановлен полный lockfile из job 151318258806 (1436 строк, 93 dependency entries); проверены pins, registry origin и integrity. npm ci вместо повторного resolution. Добавлен явный production NODE_ENV для library build и проверка отсутствия оставшихся обращений; это проверяемая гипотеза исправления, а не доказанная причина сбоя.
- Применён точный formatter diff Vue SFC/build; cutover harness диагностирует ожидаемый/фактический статус, mount и page errors на синтетическом профиле. Production UI, сборщик, права и версия неизменны. Новый CI требуется.

### Этап 4.2d — Vue runtime gate и visual parity

- Vue Privacy Probe 49188900216 успешно прошёл locked install, build, ZIP audit, strict privacy cutover и native browser suite. Explicit production NODE_ENV снизил размер probe до 742105 байт (+60701 к baseline 681404); предыдущий probe занимал 852645 байт. Production Verify и Vite Probe также success.
- Подготовлен независимый parity harness для Vanilla/Vue Privacy: четыре состояния согласия, два viewport и две системные темы, 16 сравнений DOM, семантики, computed styles и геометрии с допуском 1 CSS px. Screenshots и JSON report сохраняются только в artifacts. Новый parity CI ещё не выполнен.
- Production UI, права и версия неизменны. Проверка реального авторизованного ChatGPT не проводилась.

### Этап 4.2e — Общий сборщик Vue UI entrypoints

- Выделен scripts/vue-page-bundler.cjs: общий IIFE build contract для Vue страниц, explicit production mode, проверка entrypoint, отсутствия внешних chunks, runtime compilation и необработанного NODE_ENV. Toolchain передаётся явно из установленного lockfile; production сборщик пока не переключён.
- Vue probe использует этот же сборщик; отчёт содержит фактические UI module IDs. Добавлены три unit regression tests. Production package, dependencies, permissions и версия неизменны. Visual parity и новый CI должны подтвердить интеграцию.

### Этап 4.2f — Стабилизация visual parity

- Первый parity run 49189254519 прошёл сборку, ZIP, privacy cutover и native regressions, но сравнение остановилось на required-400-dark: фон кнопки отличался одним RGB-каналом. Controls CSS анимирует background-color; вероятная причина — захват промежуточного кадра после переключения темы.
- В обеих страницах parity harness использует штатный prefers-reduced-motion: reduce (base.css отключает transition-duration), сохраняя точное сравнение computed styles и допуск геометрии 1 CSS px. Production CSS не изменён. Требуется повторный CI; причина расхождения пока не подтверждена.

### Этап 4.2g — Независимые browser gates и диагностика перезапуска

- Vue probe 49189593483: shared builder, locked install, ZIP audit и strict privacy cutover успешны. Native suite остановился в orchestrator-protected-check.cjs:420 после перезапуска worker, ожидая статус отозванного согласия. Visual parity ещё не достигнут. Причина timeout неизвестна.
- Исправлен точный Prettier diff unit tests. Cutover, parity и native regressions выделены в независимые CI steps: все обязательны, без continue-on-error. Сбой одного сценария не скрывает результаты остальных. Добавлена ограниченная read-only диагностика статуса UI, RPC и ошибок после restart, без повторного решения и изменения worker.
- Production UI, сборщик, зависимости, данные, manifest, permissions и версия неизменны. Повторный CI требуется; переключение Privacy на Vue остаётся заблокированным до подтверждения всех gates.

### Этап 4.2h — Стабилизация первого кадра Privacy

- CI 49189902717: locked install, Vue build, ZIP audit, strict privacy cutover и native/protected runtime regressions пройдены, включая restart, persisted revocation, reacceptance и uninstall. Extension Verify и Vite Probe также success. Parity failed на required-400-light: фон accept button различается rgb(103,121,221) / rgb(85,104,218). Причина ещё не доказана; предыдущий reduced-motion применялся уже после навигации.
- Parity теперь задаёт reduced-motion и начальную тему до первого render, ждёт подтверждения media queries и завершения активных animations после flush стилей. Сохраняет snapshots.json даже при расхождении. Exact semantics/styles и геометрический допуск 1 CSS px неизменны. Production CSS и UI не изменены; требуется повторный CI.

### Этап 4.3a — Подключение закреплённого Vue toolchain

- Visual parity 49190143754 passed: четыре состояния × два viewport × две темы; основной Verify также success. Vue/Pinia/Vite/plugin-vue перенесены из проверенного probe lockfile в основной package.json/lockfile, без обновления существующих зависимостей. Esbuild 0.25.12 сохраняется для runtime; Vite 7.3.8 получает вложенный esbuild 0.28.2 и его platform binaries.
- Vue probe теперь использует корневой npm ci и общий toolchain, собственные manifest/lockfile удалены. Добавлены assertions pins. Объединённый lockfile подготовлен из двух проверенных lockfiles и требует реального npm ci; пока не подтверждён.
- Production UI, entrypoints, manifest, permissions и версия неизменны. Далее перенос Privacy SFC/Pinia store в app, проверка фактического Vue graph, обновление fixture и production composition.

#### Gate 7c884b2

Vue Privacy Probe полностью success, VUE_PRIVACY_PARITY cases=16, maxGeometryDeltaPx=0; native restart/uninstall пройдены. Verify, Visual и Documentation success. Отдельный Vite-only probe 49190143755 failed после restart: Privacy mounted=true, status=«Состояние не подтверждено», read-only RPC не ответил за 3s, pageErrors=[] (job 151323102221). Причина неизвестна; это остаётся обязательной открытой регрессией, не снимается и не маскируется. Разрешено проверить объединение build-time зависимостей в draft refactor PR без переключения production UI; новый CI должен подтвердить npm ci, фактическое разрешение двух версий esbuild и повторно пройти все пять workflows. Merge и production Vue switch заблокированы до полного зелёного gate.

### Этап 4.3b — Перенос Privacy UI в App

- Root toolchain npm ci/Verify, Vue Probe и Vite Probe ревизии e9a71aa пройдены, включая обе версии esbuild и браузерные сценарии. Visual/Documentation на момент подготовки ещё выполняются.
- Перенесены без изменения поведения `PrivacyPage.vue`, Pinia store и Vue entry в `src/app/privacy/ui/`. Probe использует эти исходники; дублирующие prototype source files удалены. Временно явный preview inventory покрывается фактическими Rollup module IDs и отдельно запрещён в прежнем production graph; добавлены негативные tests отсутствующего UI, привилегированного импорта и неожиданного vendor.
- Production entrypoint/HTML, CSS, Worker/Core, permissions, manifest и версия пока неизменны. Следующий атомарный cutover объединит графы, уберёт preview inventory и сохранит исходный Vanilla только в test fixture для parity. Новый CI и полноценная SFC typechecking ещё не подтверждены.

### Этап 4.3c — Production Privacy cutover

- Privacy HTML содержит только mount root, production privacy.js компилируется из `src/app/privacy/ui/index.ts` через общий Vue builder. Остальные шесть entrypoints остаются на esbuild 0.25.12; build graph объединяет фактические ESBuild и Rollup module IDs/edges, проверяет полное покрытие TS/SFC, разрешённые Vue vendor modules и ownership. Preview inventory исключения удалены.
- Vanilla controller/HTML перемещены исключительно в тестовую reference; Vue parity сравнивает фактический production package с этой reference. Vite-only probe пересобирает шесть runtime entries и проверяет идентичность Vue Privacy; Vault fixture использует production Vue builder. Состав dist, manifest, permissions, policy и версия неизменны. Добавлены TS checks для store и composition root (не полная SFC template typechecking).
- Новый CI обязателен, включая npm ci, graph, strict ZIP, native/Vault и 16 parity cases. Реальный авторизованный ChatGPT не проверялся. Production cutover в draft branch не означает выпуск релиза.

#### Gate предыдущего этапа

054a4b2: Verify, Vue Privacy Probe, Vite Probe и Documentation success; Visual failed в native-popup-check.cjs:128 (ожидание доступности new-project после restart legacy Orchestrator fixture, job 151325614022). Остальные три Visual jobs success. Запрошен повтор только failed jobs workflow 49190921927 без изменения критериев. Причина timeout неизвестна; cutover подготовлен отдельным commit, включение после полного gate.

### Этап 4.4a — Options form model

- Выделен `src/app/options/settings-form.ts`: преобразование типизированных настроек в значения полей, обратное преобразование, миллисекунды/секунды, сохранение скрытого smartDisabledMarkers и preview стартовых инструкций. Vanilla Options продолжает использовать прежние HTML, validation, focus/navigation, theme, privacy gate и revision-bound save RPC.
- Добавлены четыре регрессии: полный round-trip defaults, единицы/boolean/disabled markers, invalid input без нормализации, preview. Vue Options пока не подключён.
- Production Privacy cutover 65a6851: Verify success; Vite Probe 49191625805 failed на restart legacy Orchestrator fixture (native-popup-check.cjs:128), не на Vue build. Остальные gates требуют завершения. Новый commit не меняет Worker, manifest, permissions или version.

- В повторяющийся legacy restart harness добавлена диагностика readiness, privacy gate, inert и ошибок страницы при прежнем timeout. Assertion не ослаблена, никаких повторных RPC/решений. Vue Privacy Probe 49191625791 полностью success. Независимый Options refactor и диагностика могут проверяться в draft PR, но открытый Vite-only restart failure остаётся обязательным gate для следующего cutover/merge.

### Options — исправление контрактов формы

3535062: Vue/Vite Probe, Visual и Documentation success; Verify failed TS2345 в optionsFieldValues и выявил formatter diff options.ts. Исправлена проверка theme через явное сужение union до допустимых строк; сохранён fallback DEFAULTS.theme. Применён точный formatter diff и добавлен regression test неизвестной темы. Требуется новый CI; Options остаётся Vanilla, бизнес-логика и разрешения не меняются.

### Options — выделение presenter

ad0763d: TypeScript contracts и module candidate прошли, Verify остановился на Prettier в settings-form.ts; применён точный diff. Выделен `src/app/options/options-presenter.ts`: page-local revision, скрытые smartDisabledMarkers, load/save через существующий admission RPC и проекция полей. DOM сохраняет native validation, focus, notices, навигацию и theme. Добавлены пять unit tests revision, admission, late reply, reset и отсутствия replay. Options пока Vanilla; новый CI требуется. Worker, Core, policy, permissions и версия неизменны.

### Options — выделение validation projection

- `165fd16`: Extension / Verify success после исправления асинхронного теста presenter; остальные gates ещё выполняются.
- В `options-validation.ts` выделены прежние правила выбора первого невалидного поля, сообщения и маршрутизация ошибок доменной проверки. Native HTML validity, focus, aria, раскрытие и навигация остаются у DOM adapter. Добавлены четыре unit regression tests. Vue cutover, Worker, Core, policy, permissions и версия не меняются.

### Этап 4.4c — Vue Options preview probe

- 454bdb7: все пять workflows success. Изолирован первый Vue SFC для предпросмотра Smart Task; Pinia владеет только его реактивным значением. Общий mountOptions adapter сохраняет прежний DOM, native validation, настройки, privacy gate и revision-bound RPC. Production entry остаётся Vanilla.
- Отдельный probe копирует production package и заменяет только options.js; проверяет исходный пакет, состав файлов, границы импортов, размер и ZIP audit. Browser gate использует действующую политику, проверяет монтирование, реактивный preview, отсутствие сохранения черновика и прежний consent cutover. Новый CI и визуальная parity ещё не подтверждены. Следующий этап — миграция формы и навигации, без cutover до полной parity.

#### Gate 68e7182

- Visual, Documentation, Vite Probe и Vue Privacy Probe success. Vue Options probe 49283800209 подтвердил mount, reactive preview, отсутствие сохранения черновика, strict privacy cutover и ZIP audit. Размер изолированного пакета 790312 байт (+47698 к production 742614); production Privacy parity 16/16, максимальное отклонение 0 CSS px.
- Extension / Verify 49283800308: typecheck и сборка успешны; остановка на Prettier в двух файлах. Применён точный formatter diff из job 151633112781. Повторный gate обязателен. Полная визуальная parity Options и реальный авторизованный ChatGPT ещё не проверены; production Options остаётся Vanilla.

### Этап 4.4d — Vue Options navigation

- Изолированный `OptionsNavigation.vue` и Pinia navigation store отображают активную ссылку. Общий DOM adapter сохраняет разрешение hash, выбор секции, скрытие остальных разделов, focus и history.replaceState. Vanilla entry использует прежний renderer; обе версии сохраняют один controller и presenter.
- Browser probe дополнен проверками mount, hashchange, неизвестного hash без переписывания URL, раскрытия диагностики, перехода к невалидному полю и сохранения несохранённого черновика. Новый CI и полная визуальная parity ещё не подтверждены. Production Options не переключён.

### Этап 4.4e — Vue Options appearance

- Подготовлен изолированный `OptionsAppearance.vue` с Pinia projection темы. Native radio group остаётся частью формы; общий controller синхронизирует theme при load, change и reset. Preview, validation и revision-bound RPC не дублируются.
- Browser probe расширен проверкой загрузки темы, немедленного preview, отсутствия записи до submit, сохранения с новой ревизией, локального reset без записи и восстановления сохранённой темы после reaccept. Новый CI и полная parity ещё не выполнены. Production Options остаётся Vanilla.

#### Gate 91cf0e6 — browser synchronization

- Vue probe 49289566463 success: navigation mount, hashchange, fallback, error focus и сохранение черновика подтверждены; Vite Probe и Documentation success. Verify остановился на Prettier; точный diff подготовлен в 1c4cb2b.
- Visual 49289566507 failed в Module candidate / native, job 151653140609: timeout `orchestrator-transport-check.cjs:463` при ожидании выбранного проекта. Запрошен повтор failed jobs без ослабления критериев. Обнаружен возможный race: refresh публикует options до завершения загрузки tasks, а run отвергает change при busy. Browser harness теперь ждёт завершения refresh (aria-busy=false, доступный select и наличие option), сохраняя исходную проверку выбранной задачи. Добавлена read-only диагностика на timeout. Причина конкретного сбоя ещё не доказана; новый CI обязателен. Production Orchestrator не изменён.

### Этап 4.4f — Vue Smart Task fields and draft projection

- 48bb16c: Vue probe 49290307773 success, включая appearance mount, theme preview, revision-bound save, local reset и reaccept. Изолированный пакет 793507 байт (+50853 к production). Vite Probe success. Verify остановился на Prettier в OptionsAppearance.vue; применён точный formatter diff.
- В probe перенесены семь полей секции Smart Task. Общий OptionsNumberField сохраняет native number constraints, имена, порядок, label и error target. Pinia draft store заменяет preview-only store, получает candidate от существующего presenter и вычисляет preview; очищается при privacy halt. Нативные поля пока остаются источником raw values, без v-model.number, а CAS и validation остаются в текущем controller/presenter.
- Browser gate расширен проверкой состава и ограничений полей, сохранения и восстановления guidance, reset и preview. Production entry остаётся Vanilla. Новый CI и полная визуальная parity ещё не подтверждены.

### Этап 4.4g — Vue Options recovery and markers

- fdd4806: Vue probe 49291004949 success, Smart Task constraints/save/reset/restore и privacy gates подтверждены; размер 795936 байт (+53254 к production). Vite Probe success. Verify остановился на Prettier в двух файлах; применён formatter diff.
- В изолированном probe перенесены четыре поля восстановления и семь маркеров. OptionsNumberField расширен notice-only режимом для сохранения прежнего DOM и маршрута ошибки восстановления. Маркеры сохраняют required, maxlength=64, порядок и имена; domain validation, hidden disabled markers, privacy gate и CAS не меняются.
- Browser gate проверяет native constraints, toggles, отклонение дубликата маркера с переходом в секцию, сохранение, reset и restore. Production Options остаётся Vanilla. Новый CI и полная визуальная parity ещё не подтверждены.

### Этап 4.4h — Vue prompt editor

- Применён точный formatter diff к recovery section и browser harness. В probe перенесены стратегия, политика отсутствующего статуса, стартовый toggle, пять шаблонов и локальный reset. OptionsPreview теперь дочерний компонент редактора, а не отдельный mount. Literal template variables защищены v-pre. Native fields и общий presenter остаются источником валидации и сохранения.
- Browser gate дополнен проверками constraints, буквальных переменных, отключения стартового preview, scoped reset без сброса маркеров и сохранения стратегии. Production Options не переключён; полный CI и visual parity ещё не подтверждены.

#### Gate c11817c — recovery and markers

- Visual и Documentation success; Verify остановился на Prettier, diff включён в dfd1308. Vue probe 49291545175: сборка, ZIP audit, navigation и preview success, но timeout waitTheme('dark') после теста дублирования маркера. Возможная причина — расширенный fixed footer с сообщением валидации при узком viewport; теперь тест закрывает уведомление штатной кнопкой после подтверждения ошибки и добавляет диагностику hit-test, checked, theme и privacy access. Критерии сохранения и timeout не ослаблены. Причина конкретного timeout ещё не доказана.
- Vite Probe 49291545221: timeout RPC consent после перезапуска Worker (`orchestrator-protected-check.cjs:426`), UI mounted, reply null. Запущен повтор failed jobs; этот сценарий не использует Vue Options probe. Production Worker и runtime не менялись.

### Этап 4.4i — remaining Options form sections

- Vite Probe 49291545221 attempt 2 success; restart timeout не воспроизвёлся. dfd1308 и 6ed6466 включены в refactor branch.
- В изолированном Vue probe перенесены continuation, limits, stop и diagnostics. Сохранены native attributes, units, labels, error targets и порядок полей. Footer, sections visibility, consent и revision-bound RPC остаются в общем adapter; новый production cutover не производится.
- Browser gate дополнен проверками mount всех оставшихся секций, порядка полей, преобразования секунд в миллисекунды, сохранения лимита и match mode, отсутствия записи черновика и восстановления после reaccept. Новый CI и полная DOM/visual parity ещё не подтверждены.

#### Gate 6ed6466 — confirmed footer hit-test

- Vite Probe и Documentation success; Vue probe 49293053553 подтвердил prompts constraints/variables/reset, но повторил timeout theme. Диагностика: theme=system, checked=system, privacy=allowed, radioVisible=true, hitFooter=true, noticeHidden=true. Перекрытие footer подтверждено; закрытие notice само по себе недостаточно.
- Уточнён scroll-padding-bottom для узкого Options viewport с учётом максимальной высоты fixed footer (без изменения layout, цветов или DOM). Browser harness прокручивает control в центр, требует положительный hit-test и только затем выполняет обычный Puppeteer click; никаких synthetic click или ослабления assertion. Новый gate обязателен. 26e9d2a сохраняет буквальные токены шаблонов в строковой константе вместо v-pre, поскольку Prettier менял пробелы в literal tokens.

### Этап 4.4j — single Options Vue app

- 5a540a2: Extension Verify success. В изолированном probe создан OptionsApp.vue: единственный Vue mount в существующей форме #settings; OptionsNavigation подключён через Teleport в существующий sidebar. Сохранены исходный порядок восьми секций и diagnostics details, footer, IDs и нативные контролы. Notice center и workspace shell остаются за пределами Vue ownership, чтобы не менять lifecycle общего theme.ts.
- Browser gate требует ровно один data-v-app, один form и девять ссылок навигации; сохранены остальные функциональные assertions. Production HTML/JS entry не переключены. Полная visual parity, SFC template typecheck и новый CI ещё не подтверждены.

### Этап 4.4k — Options parity gate

- 5a540a2: все пять workflows success; Vue probe подтвердил все секции и исправление footer. 3120543 включён в refactor branch.
- Новый options-parity.cjs сравнивает production Vanilla Options и изолированный Vue package в двух отдельных профилях с реальным consent и одинаковыми synthetic settings. Матрица: 9 sections × 3 viewports (400/900/1280) × 2 color schemes = 54 cases. Проверяются порядок DOM, атрибуты, тексты, значения и native validation state, computed styles, геометрия с допуском 1 px, page errors. Служебные Vue mount attributes и comment anchors исключены; сохраняются screenshots и snapshots.json. Gate добавлен в Vue workflow, evidence публикуется даже при failure.
- Это ещё не результат parity: новый CI должен подтвердить все 54 случая. Production cutover не выполнен, SFC template typecheck остаётся отдельной задачей.

### Этап 4.4l — Vue SFC template typecheck

- 3120543: Verify, Vite Probe и Vue Probe success. Browser probe подтвердил single mount, 9 navigation links, сохранение, reset, восстановление всех секций. Размер probe 810685 байт (+67925 к production).
- Добавлен отдельный tsconfig.vue.json с strictTemplates для production Privacy и Options probe; общий wildcard shim исключён из этой проверки, чтобы не маскировать props и template expressions. В CI используется одноразовый pinned npm exec (TypeScript 5.8.3 и vue-tsc 2.2.12), по аналогии с существующим typecheck:contracts. package.json, package-lock.json и runtime dependencies не меняются. Gate запускается независимо от результата parity после успешной сборки Options probe.
- Новый SFC gate и Options parity ещё не выполнены. Production Options cutover не производится до подтверждения проверок.

#### Gate 8776840 — full Options parity

- Vue probe 49294728887: все функциональные Options tests success, DOM/geometry parity 54/54, maxGeometryDeltaPx=0; evidence artifact 16755205837 (108 Options screenshots и snapshots). Visual, Vite Probe и Documentation success.
- Strict SFC gate обнаружил единственный TS2322 в production PrivacyPage.vue: nullable policyUrl несовместим с href. Используется nullish conversion в undefined, сохраняющая отсутствие href при недоступном policy URL; hidden binding остаётся прежним. Options SFC diagnostics отсутствуют. Применён точный formatter diff к parity harness и tsconfig.vue.json.
- Повторный gate обязателен перед production Options cutover. Production Worker, consent rules, dependencies и version не изменены.

### Этап 4.4n — production Options cutover candidate

- 84d3704: Verify, Vue Probe (включая strict SFC typecheck и 54-case parity) и Vite Probe success.
- Vue Options UI перенесён из prototypes в src/app/options/ui. Production module graph собирает Privacy и Options через общий Vite SFC builder, остальные пять entries через esbuild. Options получает отдельный точный allowlist application sources, vendor modules и Vue export helper. Worker/Vault/ChatGPT DOM ownership не ослаблены. Vite probe переиспользует оба UI build graph.
- Vanilla HTML и entry сохранены как test-only options-vanilla fixtures; options-build теперь копирует production Vue и строит отдельный Vanilla reference. Parity сравнивает независимые пакеты. Production HTML пока сохраняет исходную разметку как mount target; её удаление — отдельный этап после CI. Нет изменений manifest, runtime dependencies, version или release.
- Новый cutover candidate требует полного CI; результаты предыдущей ревизии не считаются результатом новой production сборки.

#### Gate a94ce04 — production Options validation

- Vue Probe 49296996793, Visual 49296996499 и Documentation 49296996671 success. Production Options single mount, consent, functional scenarios и strict SFC typecheck подтверждены. Independent Vanilla parity 54/54, maxGeometryDeltaPx=0; production 810693 bytes, Vanilla 742768 bytes, delta 67925.
- Verify остановился на Prettier; применён точный formatter diff. Vite Probe 49296996837 остановился на byte equality: 106642 vs 106646 bytes, различие в строке v-if. Предполагаемая причина — момент загрузки Vue compiler относительно установки NODE_ENV в Vite. Production mode теперь задаётся до import Vite/plugin-vue и явно в buildVuePage. Byte equality и allowlists сохранены; повторный CI должен подтвердить причину и исправление.

### Этап 4.4o — remove duplicate Options markup

- Production options.html сохраняет workspace shell, notice center, empty settings form и navigation Teleport target. Содержимое подразделов и footer теперь существуют только в OptionsApp.vue и дочерних SFC. Удалён лишний navigation.replaceChildren().
- Frozen Vanilla fixture остаётся без изменений. Добавлена проверка пустых production mount targets и наличия оригинальных контролов в fixture. Повторный functional/DOM parity, SFC typecheck и полный CI обязательны. Cutover по-прежнему только в refactor branch.

### Этап 4.5a — Popup parameter presentation

- 529e019: Verify и Vite Probe success, включая byte equality двух Vue UI bundles. Остальные workflows ещё проверяются.
- Popup разделён на command/editor composition (popup.ts, 913 lines), DOM view (view.ts, 394 lines) и чистые UI projections. Первый шаг: вынесены PopupStatus/PopupLog/PopupSettings в view.type.ts и projection параметров в parameters-presenter.ts. Active snapshot, maxIterations, Smart contextual continuation, disabled completion marker и units сохранены. Существующий DOM adapter использует projection; новые Vue компоненты ещё не монтируются.
- Добавлены unit tests Classic, active Smart snapshot и disabled marker. Privacy gate, polling, stale reply admission, Start/Stop/Restore, editor и RPC не изменены. Следом — status/checks/log projections и изолированный Vue Popup probe. Новый CI обязателен.

### Этап 4.5b — Popup status, diagnostics and journal projections

- 529e019: все пять workflows success после повторного Visual (attempt 2); Options final parity 54/54, maxGeometryDeltaPx=0, SFC success, package 786156 bytes. Restart consent timeout не воспроизвёлся при повторе; причина флака не установлена. 70639bd и 808fd37 включены в refactor branch.
- Вынесены status-presenter.ts, diagnostics-presenter.ts и journal-presenter.ts. DOM adapter сохраняет прежние IDs, review checkbox, кеши, logRevision и filter state. Status использует один clock snapshot, а journal сохраняет ограничение 40 записей до фильтрации, порядок и copy text. Добавлены четыре pure projection tests. Polling, admission, command handlers, editor и RPC не изменены.
- Следом изолированный Vue/Pinia Popup probe. Production Popup остаётся Vanilla; новый CI ещё не подтверждён.

### Этап 4.5c — isolated Popup parameters Vue fixture

- 808fd37: все пять workflows success; 3248ec4 включён в refactor branch.
- Первый Vue Popup fragment: PopupParameters.vue и Pinia parameters-store используют существующую pure projection. createPopupView принимает опциональный projection renderer; default Vanilla path остаётся прежним. Fixture использует тот же view adapter, исходный popup.html, ui.css и synthetic Classic/Smart snapshots, не подключает controller, RPC или ChatGPT.
- Browser gate сравнивает сводку параметров в 16 уникальных сценариях (4 states, 2 themes, 2 heights), дополнительно проверяет возврат к Classic после последовательных смен состояния. Geometry threshold 1px, DOM attributes/text/styles, screenshot evidence, exact unchanged dist. Typecheck SFC расширен на Popup prototype. Результаты CI ещё не подтверждены. Production Popup остаётся Vanilla, интеграция Vue с реальным controller — отдельный этап.

#### Gate 3248ec4

- Vite Probe и Vue Probe success; Verify остановился на Prettier в diagnostics-presenter.ts и status-presenter.ts. Точный formatter diff применён. Popup fixture сравнивает текст непосредственных text nodes, исключая незначимые различия форматирования между HTML и SFC. Проверка нового fixture и полный CI ещё предстоят.

### Этап 4.5d — Popup diagnostics and journal Vue fragments

- 3248ec4: четыре workflows success, Verify только formatter failure; 357f889 и 02831a9 включены в PR.
- PopupChecks.vue и PopupJournal.vue используют projected rows в Pinia lists-store. Общий view сохраняет summary, toolbar, кеши, logRevision, 40-record bound, filter и copyText; Vue owns only list children. Controller и production entry не изменены.
- Parity расширен на diagnostics и journal DOM, два viewport и обе темы, с проверкой mixed checks, 60 total/40 visible logs, warning filter, no matches, copy и empty state. 16-case gate и SFC check требуют нового CI. Status panel переносится отдельно из-за native acknowledgement/control contract.

#### Gate 02831a9 — formatter

- Verify 49310200545 остановился на форматировании popup-parity.cjs; исправлен точный diff. Новый fixture ещё проверяется.

### Этап 4.5e — Popup run status Vue panel

- 25fe8ca: Popup parity 16/16, maxGeometryDeltaPx=0.423095703125; list bound/filter/copy/empty confirmed. Vite Probe success. Strict SFC gate failed on data-state, Verify on formatting; applied exact formatter layout and explicit dataAttributes for data-state/data-tone without disabling strictTemplates.
- PopupStatusPanel.vue + status-store render run status, controls, progress and review panel from typed projection; native review checkbox/result and confirmation disabled remain owned by existing adapter. Failure patch preserves the old fail behavior and updates Vue-owned state. No command handler or RPC changed.
- Isolated parity now includes 28 cases (7 states x 2 themes x 2 heights), live form properties, review acknowledgement, busy restriction, held pause, restore and connection failure/recovery. Requires new CI. Production Popup remains Vanilla.

### Этап 4.5f — Popup editor draft model

- Вынесен editor-model.ts: typed field input, преобразование секунд, active/inactive Smart fields, marker enablement, template draft и routing domain validation. DOM adapter остаётся владельцем native inputs, focus, selected prompt и section visibility. Сохранены once/chat scopes, RPC и discard flow.
- Добавлены четыре regression tests. Применён точный formatter diff 251966a для PopupStatusPanel.vue. Новый CI и полный перенос editor в Vue ещё предстоят.

#### Gate 251966a — animation settling

- Vite Probe success. Vue Probe 49311359973 failed during repeated Classic snapshot: disclosure chevron measured ~25px while transitioning vs settled 18px. Added reduced-motion media emulation and wait for animations to settle before capture, without widening the 1px geometry tolerance or weakening state comparison. This is a suspected timing issue in the fixture, not a confirmed UI regression. SFC gate and repeated parity must be verified again.

### Этап 4.5g — Popup editor native fields Vue prototype

- Main, Limits and Protection section contents relocated to isolated SFCs by preserving original HTML controls, IDs, labels, required, bounds and steps. Production editor, profile RPC and command handlers unchanged. No v-model duplication: native inputs remain draft authority.
- Browser fixture checks mount, Classic/Smart visibility, native constraints, exact milliseconds conversion, invalid empty number routing through shared editor-model, and protection checkbox interaction. These are isolated synthetic fixture assertions, not a real profile save or full editor parity. Remaining sections (Markers, Prompts, Profiles), real controller integration and full editor parity still required.
- Verify 49311884152 reported only two formatter diffs before tests; exact diff applied. New CI pending.

### Этап 4.5h — complete editor section templates

- Markers, Prompts and Profiles contents relocated to isolated Vue SFCs; all six editor sections now have Vue templates with original native IDs and attributes. Dynamic marker list, prompt switching and profile options remain owned by existing controller. No v-model duplication or RPC changes.
- Browser fixture asserts mounts, marker container and toggle buttons, template choices, textarea constraints and variable selection, profile controls and native disclosure. These are structural/native checks only: actual marker fill, prompt edit, profile persistence and full editor parity require controller integration. Applied exact fixture formatter diff from 49312373639. New CI pending.

### Этап 4.5i — single Vue Popup composition and controller entry

- PopupApp.vue composes all ten SFCs through Teleport into existing native shell targets; one Pinia and one mount root (hidden, no layout box). mount-ui.ts clears target children before mounting, preserves workspace/form shell and native control IDs. Shared mount used by synthetic parity and isolated controller entry.
- Existing popup.ts becomes composition root delegating to mountPopup(view) in popup-controller.ts. Same state initialization, event handlers, admission, polling, settings/profile RPC; Vanilla entry passes default view. Controller receives already mounted Vue projection adapter in controller-entry.ts. No new runtime dependencies or manifest changes.
- Exact formatter diff 269ee1f applied. Production Popup remains Vanilla. Single-mount parity and controller package installation tests still required.

#### Installed Popup controller gate

- Isolated package replaces only popup.js, verifies unchanged production bytes, excludes privileged Worker/Vault/ChatGPT DOM sources and synthetic fixture entry, audits exact ZIP. Actual browser test installs disposable copy with synthetic intercepted ChatGPT page, active privacy policy, native popup, real controller and manager RPC. Checks marker enablement, prompt draft switching, preset creation, per-chat apply, discard and consent revoke; asserts zero sends. Test-only host permission grant exists exclusively in disposable browser installation, not candidate ZIP. No release or production cutover. New gate pending.

#### Gate 2d3314e — sender boundary correction

- Vite Probe success, Vue synthetic parity 28/28 and maxGeometryDeltaPx=0; all editor section checks, status/list scenarios and strict SFC typecheck passed. Isolated controller build 846680 bytes (+58326), ZIP audit success.
- Installed controller test reached confirmed preset save, then attempted MANAGER_DATA from privacy.html. registerManagerStorageMessages intentionally admits only top-level active popup.html/dashboard.html; privacy sender receives no reply. Corrected readback to use installed native Popup and post-revoke blocked Popup with old consent revision. Worker admission and sender allowlist unchanged. Full integration gate still requires rerun.
- Applied exact Verify formatter diff to popup-build.cjs, popup-controller-check.cjs and popup-controller.ts.

#### Extended editor lifecycle gate

- Installed controller fixture additionally tests dirty-draft confirmation before loading a saved preset and resetting to the current chat profile. Rename/delete use real manager RPC; first delete click must not remove data, second confirms removal. Checks named preset removal does not mutate per-chat profile. Explicitly verifies Privacy sender receives no manager reply. Zero actual chat submissions remains mandatory. Added assertions are pending CI; no production behavior changes.

### Этап 4.5k — independent installed editor parity

- 91d969d Verify and Vite success; Visual and Vue runs cancelled by newer 526fbcd. 526fbcd independently adds lifecycle tests and unauthorized Privacy sender regression; Verify success. Preserved these changes rather than overwriting the concurrent branch update.
- Controller gate now runs identical native Popup interactions and real RPC against two independent disposable browser profiles: Vanilla dist and isolated Vue package. Captures six editor sections after reset, compares semantic DOM, live form properties, computed styles and geometry (1px tolerance); screenshots and snapshots retained. Reduced motion and animation settling enabled. Lifecycle assertions retained for both packages. No actual chat sends, no Worker/manifest changes, no production cutover. New gate pending.

### Этап 4.5l — Popup production build cutover candidate

- 15 UI sources relocated from prototype to src/app/popup/ui, production popup.ts composes Vue/Pinia and existing controller. Build graph now has four esbuild runtime entries and three Vite UI entries; explicit Popup source/vendor allowlist, isolated UI ownership, unchanged privileged boundaries, Vite byte equality and negative regression tests.
- Frozen Vanilla HTML and entry under tests/browser; installed editor parity compares actual production copy vs Vanilla reference. Production-copy report verifies every package byte; only popup.js/popup.html may differ in reference. Existing HTML remains unchanged until separate cleanup step to preserve static visual fixture compatibility.
- Candidate prepared without changing active PR until the prior installed editor gate is confirmed. No new dependencies, permissions, version or release changes. Candidate requires its own CI after attachment.

#### Gate 6ff184e — cutover prerequisite confirmed

- Verify, Vite, Visual, Documentation success. Vue job 49315114243: synthetic Popup parity 28/28, installed Vanilla/Vue profile lifecycle and consent revocation success, editor parity 6/6 maxGeometryDeltaPx=0, zero sends, SFC and ZIP audit success. Production Options parity 54/54 maxGeometryDeltaPx=0.
- The separate Options/Privacy boundary test timed out waiting for initial consent text while its diagnostic observed exactly the expected text, mounted=true, readyState=complete, pageErrors=[]; likely RAF polling starvation on background Privacy page. Changed only waitStatus to numeric polling 100ms, not timeout or expected state. Cause requires CI confirmation.
- Prior installed Popup gate satisfied; attaching production cutover candidate to refactor PR, not merging or releasing. New production CI must confirm graph, size budget, installed editor parity and existing regressions before legacy HTML removal.

### Этап 4.5m — Popup shell cleanup

- 1e9bb70: production Vue job success (productionCopy=true, 846680 bytes, Vanilla 788354 bytes), status/list parity 28/28, installed editor parity 6/6, both maxGeometryDeltaPx=0; lifecycle/RPC, revoke, zero sends, SFC and ZIP audit success. Vite Probe success, including byte equality. Privacy numeric polling passed. Verify's two failures were unit fixtures importing production Vue entry via esbuild without SFC loader.
- Controller unit fixture imports and explicitly mounts popup-controller.ts with same mock platform/DOM; stale STATUS and privacy assertions unchanged. Removed duplicate status, parameter summary and six editor section children from production HTML (18389 -> 7883 characters); kept form, shell, disclosure targets and footer. Render-only visual fixture uses frozen Vanilla HTML; smart-controls fixture still mounts actual production shell with real Vue entry. Mount adapter retains replaceChildren for fixture compatibility. Static shell regression added. New CI must verify cleanup; no release or manifest changes.

### Этап 4.6a — Dashboard presentation model

- Extracted pure Dashboard state/profile/name/settings resolution, card mode, grouped controls and capacity metrics to dashboard-presenter.ts. Existing DOM adapter keeps card cache, focus restoration, refresh, RPC, permissions and selection ownership. Queue priority, stale inactive route handling, legacy completion and Smart hold restrictions unchanged.
- Added four tests for mode, temporary profiles, group controls and counts. Applied exact Popup shell regression formatter diff from 49316717265. No Vue Dashboard cutover or behavior change; new CI pending.

### Этап 4.6b — Dashboard card presentation

- Extracted card status, detail, counters, progress, next-run summary and primary/stop action projection into dashboard-presenter.ts. Kept DOM structure, card signature, selection, focus restoration and RPC in the original controller.
- Added three regressions for historical counts, recovery precedence and command availability. All five CI workflows passed on 235a48d; new CI pending.

### Этап 4.6c — Dashboard history and saved profiles

- Extracted history statistics, duration summary, entry labels and saved-chat projection into dashboard-presenter.ts. Kept DOM, FORGET requests, tab opening, error handling and refresh in the controller. Added three regressions for outcomes, empty state and saved routes.
- 5ca17e0: TypeScript contracts and module candidate passed; Verify stopped at Prettier. Applied the exact formatting diff from run 49327016143. New CI pending.

### Этап 4.6d — Dashboard profile editor model

- Extracted typed draft projection, numeric conversion, Smart Task preview and profile validation into dashboard-editor-model.ts. Retained native controls, field disabling, preset RPC, dialog lifecycle and marker preservation. Added three unit regressions.
- e4a8be9: TypeScript contracts and module candidate passed; Verify stopped at import formatting. Applied the exact formatter change from 49327386043 (removed the unused automationSettings import during extraction). New CI pending.

### Этап 4.6e — pre-Vue regression gate

- 091d84b: TypeScript contracts, module candidate, Vite, Vue and documentation passed. Verify failed on three cross-realm deepStrictEqual assertions (editor round trip, empty history, saved chats); actual and expected values matched. Normalize VM results using structuredClone in tests only, retaining strict structural assertions.
- Visual failed in the legacy native fixture after protected Orchestrator restart: privacy page mounted, status unconfirmed and consent RPC reply absent. Module candidate privacy, visual and native jobs passed; cause remains unconfirmed. Keep Vue Dashboard probe pending until the regression gate is green. No timeout or privacy check changes.

### Этап 4.6f — isolated Vue Dashboard cards

- 7f2335b: all five CI workflows passed, including legacy native Orchestrator restart (previous timeout did not recur; root cause remains unknown).
- Added Vue/Pinia card fixture under prototypes/vue/dashboard, sharing the production presenter and comparing frozen Vanilla card markup. Browser probe covers seven card modes, busy/permission transitions, native selection and command events, two widths and two themes. Strict semantics and geometry tolerance of 1 CSS px. No worker RPC or production cutover. CI pending.

### Этап 4.6h — Dashboard card UI sources

- c15966b: all five workflows passed. Dashboard card parity 12/12, maximum geometry delta 0 px; SFC templates passed (49343388044).
- Moved SFC and Pinia store to src/app/dashboard/ui, extracted type contract and mount/unmount adapter. Fixture imports the actual App UI, retains synthetic state and Vanilla reference only. Temporary explicit preview inventory excludes exactly three UI runtime files from the production graph, rejects accidental inclusion and requires the probe to emit every listed source. Production entry unchanged. New CI pending.

### Этап 4.6i — Dashboard controller adapter

- a1d4f06: all five workflows passed, Dashboard parity 12/12, 0 px.
- Extracted mountDashboard into dashboard-controller.ts; production composition root remains Vanilla. Optional Vue card mount receives current presenter projections, controller-owned selection and action handlers, stable tab order and unmount on privacy halt. Revalidates current tab/action state before dispatching Vue events. Existing native editor, legacy card cache and worker RPC remain in controller.
- Added isolated candidate build replacing only dashboard.js, explicit source checks and ZIP audit; not a production cutover. Installed controller behavior and focus/selection parity require a separate browser gate. New CI pending.

### Этап 4.6j — installed Dashboard controller gate

- 5745027: TypeScript and module candidate passed; Verify stopped at Prettier in dashboard-controller-build.cjs (49347250739). Applied exact formatter diff.
- Added disposable installed-browser regression for Vanilla and Vue candidate with real worker, intercepted synthetic ChatGPT tabs, selection and removal, focus, profile/preset persistence, Classic start/pause/resume/stop, log and privacy revocation with open editor. Assert zero submissions. No production cutover; CI pending.

### Этап 4.6k — installed gate correction

- 1f66190: Verify, Dashboard parity (12/12, 0 px), SFC templates and isolated ZIP audit passed. Dashboard controller candidate: 889126 bytes vs 838260 baseline (+50866 bytes). Installed gate failed in Vanilla before lifecycle assertions: MANAGER_DATA intentionally returns only chatHistory for Dashboard, not savedProfiles/chatProfiles (49347767330).
- Corrected the test to check persisted profiles/presets via MANAGER LIST; additionally assert history-only MANAGER_DATA scope and deny both RPCs after revocation. No runtime or authorization change.
- Vite Probe 49347767361 hit the recurring Orchestrator restart timeout (mounted Privacy, unconfirmed state, absent reply). Vue native regression passed on same revision. Root cause remains unresolved; no timeout increase or retry bypass. Cutover remains blocked pending green CI.

### Этап 4.6l — Dashboard card production cutover

- 4532f6a: all five workflows passed. Installed Vanilla and Vue Dashboard both passed selection, focus, profiles, presets, Classic lifecycle, journal, revoke and zero submits (49348416064); visual parity 12/12, 0 px; ZIP and SFC audit passed. Vite restart timeout did not recur; root cause remains unproven.
- Production dashboard.ts now mounts the verified Vue card view. Dashboard is the fourth Vite UI entry; explicit dependency and ownership allowlists restored full runtime coverage, no preview exclusions. Vite probe uses the same production graph. Installed comparison builds a test-only Vanilla controller reference and verifies the Vue package is a byte-for-byte production copy. Native editor, HTML, CSS, permissions and worker remain unchanged. Legacy renderer temporarily remains in shared controller for Vanilla reference, removal is a separate cleanup after cutover verification. New CI pending.

### Этап 4.6m — visual harness cutover correction

- 8cec3e7: Verify, Vite Probe, Vue Probe and Documentation passed. Installed production copy 889126 bytes, Vanilla reference 838260 bytes; card parity 12/12, 0 px; both installed lifecycle suites passed with zero sends (49349494304).
- Visual workflow 49349494553 failed before browser capture in both actual and candidate jobs: the old visual fixture bundled the now-Vue Dashboard entry through plain esbuild. Build only that fixture through the existing locked Vue page bundler and await preparation; preserve shared notice state and all assertions. No release runtime change. Repeat CI before removing Vanilla fallback.

- bccb389: Vue, Vite and Documentation passed. Verify failed because fixture path rejection became asynchronous; Visual reached Dashboard capture but the legacy button locator compared untrimmed Vue template text. Keep the Dashboard fixture in the test-only entry inventory, await both rejection assertions and normalize button-label whitespace in both existing locators. No runtime or behavioral assertion change. Repeat CI pending.

### Этап 4.6n — remove Dashboard Vanilla fallback

- 8f8de3e: all five workflows passed, including full actual/candidate Visual and installed Vue Dashboard. Cutover confirmed.
- Dashboard controller now requires the existing card mount contract; removes Vanilla markup/cache/fallback branches. Controller remains responsible for selected IDs, stable order, privacy admission, actions and RPC. The single test-only Vanilla adapter under prototypes/vue/dashboard preserves frozen markup, keyed updates and focus restoration; both static parity and installed comparisons use it. No production editor, CSS, permissions or worker changes. New CI pending.

### Этап 4.7a — isolated Dashboard metrics and group toolbar

- a049a07: all five workflows passed after removing production Vanilla card renderer.
- Added prototype-only Vue metrics and group toolbar components with reactive projections from existing dashboardMetrics/dashboardControls, native DOM indeterminate property and typed group events. Existing HTML roots/CSS remain unchanged; no worker/RPC access in prototype.
- Extended Dashboard parity to compare 42 summary cases (320/800/1280, light/dark, none/partial/all/busy/denied/held/empty) in addition to the existing 12 card cases; verify group events, select-all transitions, busy suppression and empty controls. Production source graph remains unchanged. CI pending.

- f8837f9: Vite, Visual and Documentation passed. Verify failed only Prettier in dashboard-parity.cjs, DashboardMetrics.vue and mount-summary.ts. Vue Dashboard probe exposed a Puppeteer API misuse: `$eval` passed a single Element to callbacks written for arrays (`nodes.map` / `nodes.every`). Changed both to `$$eval`, retaining the same selected nodes and assertions; applied exact Prettier output. No production changes. New CI pending.

- 268c421 Verify, Vite and Documentation passed. Vue Privacy Probe caught two remaining Puppeteer selectors that still used `$eval` with array callbacks (`nodes.map` and `nodes.every`); the prior textual replacement did not emit the double-dollar API name. Corrected both to `$$eval` using literal-safe replacement. Existing single-element `$eval` calls remain unchanged. Candidate native/visual/privacy module checks passed. Full browser gate pending.

- 64ea4f6: Verify, Vite and Documentation passed; Visual candidate jobs passed. Browser harness installation failed across Vue Privacy, Vite, Visual and Documentation before running tests because npm returned E404 for the transitive `netmask@2.1.3` tarball. The public package registry lists `netmask@2.1.2` as the current published version. Pin that version as an explicit test-harness-only package beside Puppeteer in all CI workflows (including release verification); no production dependencies or extension bundle changes. Rerun pending.

- 86eb8a7: all five workflow harnesses installed successfully; Verify, Vite, Visual and Documentation passed. Vue parity reached summary capture and found a 1–2 RGB-channel computed-color delta on a disabled secondary button; all other captured semantics and geometry matched. Keep all attributes, typography, backgrounds and geometry exact; allow at most 2 per-channel RGB units only for disabled-button text color, report the tolerance explicitly, and retain strict comparison for every other node/style. Installed Dashboard controller lifecycle and zero-send checks passed. New Vue parity gate pending.

- 70fe595: Verify, Vite, Visual and Documentation passed. Vue parity reached the disabled-button comparison; the first tolerance implementation normalized the expected color but accidentally compared the unnormalized actual style. Corrected the test to normalize both sides before applying the 2-channel color bound. This was a test assertion bug, not a production UI change. New Vue Probe pending.

- b134b1f: Verify, Vite, Visual and Documentation passed; Vue probe still failed at the disabled-button comparison. The normalization-based comparison was unnecessarily indirect and did not isolate the style channel in the runner output. Replaced it with explicit comparisons of all non-style fields and the three non-color style entries, then a 2-unit RGB bound for the color entry only. All other comparisons remain exact. New Vue Probe pending.

- b548d78: disabled-button parity now compares all non-color fields and non-color style entries exactly, applying the 2-channel bound only to the text color. Browser CI rerun pending.

- 8204ee7: the isolated Dashboard parity fixture now captures root theme variables, color-scheme, disabled pseudo-class matching and CSS rules matching toolbar buttons. This diagnostic is to identify the 320px/light/none background mismatch; no tolerance was added for background color and production CSS remains unchanged.

- 8204ee7/529250b: diagnostics showed identical root theme variables; the Vue `all` scenario's primary button retained `:hover` while the Vanilla reference did not, and other snapshots could be captured during CSS transitions. Summary parity now moves the pointer to a neutral coordinate, waits for all Web Animations/CSS transitions to settle, asserts no toolbar button remains hovered, and restores exact style comparison. The multi-element snapshot query uses `$$eval`. No color tolerance and no production CSS changes.

### Этап 4.7b — Dashboard metrics and group actions production cutover

- 1ba84ce: all five workflows passed. Summary parity 42/42, card parity 12/12, max geometry delta 0 px; installed Dashboard controller passed Vanilla/Vue lifecycle, profile/preset, selection, journal, revoke and zero-send checks.
- Moved DashboardMetrics and DashboardToolbar SFCs into `src/app/dashboard/ui`. Added typed DashboardView mount contract and production summary adapter. The controller now injects card/summary targets and event handlers; selection, permission, busy-state and group-action admission remain in the controller. Vue renders the two projections; capacity and empty-state shell remain native. No RPC/worker/storage/manifest changes.
- The isolated parity fixture and installed-controller reference now use one composite view contract: production Vue view vs frozen test-only Vanilla view. Installed tests additionally assert the Vue toolbar mount, metric count and unmount cleanup. New CI pending.

- 463291a: TypeScript rejected direct `h(Teleport)` in the summary render adapter. Encapsulated the fragment and Teleport in `DashboardSummary.vue`; the adapter now mounts the SFC and updates its exposed projection method. This keeps the same target roots and avoids casts around Vue's built-in Teleport type. New CI pending.

### Этап 4.7c — isolated Dashboard history and saved chats

- 4.7b production summary cutover: all five workflows passed on d6841e7; 54/54 card+summary cases, 0 px; installed Vue/Vanilla controller lifecycle and zero-send checks passed.
- Added an isolated Vue history projection mounted through Teleport into existing history metrics, summary, list and saved-chat roots. It reuses `dashboardHistory` and `dashboardSavedChats`; the Vanilla reference remains frozen DOM. Browser parity adds 24 cases (4 states x 3 widths x 2 themes) and checks empty/normal/saved/long history, saved-chat open/delete event routing and empty state. No production controller or RPC changes in this step. CI pending.

- bddc9ca: Verify passed after exact Prettier formatting. Vue probe reached Dashboard history capture; the history multi-element snapshot accidentally used Puppeteer `$eval` rather than `$$eval`. Correct the selector to collect the full node set; no UI behavior or assertion is relaxed. New CI pending.

- 912eaaf: all 24 history layout scenarios compared without geometry or semantic differences. Interaction assertion assumed the first rendered saved-chat row was saved-1; the actual stable presenter order placed saved-3 first. Select the fixture row by its unique name before exercising open/delete; keep exact URL/key assertions and do not alter production ordering.

- b1fca03: saved-chat interaction locator must use Puppeteer's multi-element `$$eval` (not `$eval`); keep the lookup result/assertion in Node context because page callbacks cannot access Node `assert`. Preserve selection by unique fixture name and exact open URL/forget key assertions.

- 3110ce6: history capture reached semantic comparison. Vue retained the original static metric children underneath Teleport output, producing duplicate stats; clear the metrics/summary/saved-chat targets before mounting. Also align the history limit label with the existing HTML (`Достигнут лимит`) in both views. Keep exact DOM and geometry comparison.

- b020610: clearing history Teleport targets fixed the duplicate native/ Vue stats and the label was aligned with HTML. The remaining saved-chat parity diff is whitespace text nodes inserted between inline elements by the multiline SFC template; render each row's span and buttons contiguously to preserve the original DOM textContent exactly.

- 94382c9: card/summary/history parity 12/42/24 cases, 0 px. Vite, Visual and Documentation passed. Verify failed only the history SFC formatter. Installed Vanilla controller passed, but Vue timed out waiting for the saved preset option. Controller review found a pre-existing concurrency defect: refresh() returned immediately on an in-flight LIST, allowing presetAction to rebuild options from an older snapshot; the later debounced refresh did not rebuild the editor options. Extracted an awaitable single-flight refresh with one coalesced follow-up for overlapping callers, retaining the existing 200 ms debounce for storage/tab notifications and privacy checks before LIST. This removes the identified race; whether it caused the installed timeout must still be confirmed. Added deterministic deferred-read tests and diagnostic output on preset timeout without relaxing assertions. Applied exact Prettier output to the history SFC; no history production cutover yet.

### Этап 4.7d — Dashboard history production cutover

- 8f85b7e: all five workflows passed after rerunning the failed Vite Probe job (49517387368). Card/summary/history parity 12/42/24 cases, 0 px; installed Dashboard controller passed both implementations. The Orchestrator restart timeout did not recur; its root cause remains unresolved.
- Move the verified history SFC and mount adapter into the production Dashboard UI. Extend the composite view contract to own history and saved chats, keep callbacks and RPC in the controller, and unmount all roots on privacy halt. The standalone parity fixture now uses the same composite contract; the native reference remains test-only. Extend installed checks for history mount, saved-chat projection and cleanup after revocation. No CSS, storage, worker or manifest changes. New CI pending.

### Этап 4.8a — isolated Dashboard editor template

- 8a1587c updates the history parity source assertion to the production path. Verify passed; remaining CI results pending at the start of this independent prototype step.
- Added a test-only Vue form with the existing Dashboard dialog markup, preserving native field constraints and literal prompt variables. The fixture uses dashboardEditorDraft for Classic/Smart/inherited states and compares 18 editor scenarios at three widths and two themes. Includes mode switching, numeric validation and inherited field disabling. This is a markup and native-control parity step, not a production controller migration; no runtime, CSS, permissions or worker changes. New CI pending.

### Этап 4.8b — Dashboard editor markup production cutover

- 0a0e9fc: all five workflows passed. Dashboard parity 12/42/24/18 cases (96 total), 0 px; installed Vanilla/Vue controller lifecycle and zero-send checks passed. Production bundle 895650 bytes.
- Move verified editor SFC to src/app/dashboard/ui and mount it before controller registers native form events. Both production and isolated parity use the same editor mount adapter. Keep native form controller, draft conversions, profile/preset operations, privacy dialog behavior and static HTML reference unchanged in this step. Installed gate asserts the Vue editor mount and unique form. Extend production dependency allowlist; no worker, CSS, storage or permission changes. Static HTML reference cleanup and controller separation remain follow-up work. New CI pending.

### Этап 4.8c — remove duplicated Dashboard editor markup

- Freeze the original Dashboard HTML as tests/browser/dashboard-vanilla.html. Production HTML retains the native dialog shell; the verified Vue SFC is the sole source of editor form markup. The isolated parity harness uses the frozen HTML only for Vanilla. The installed reference replaces only dashboard.html and dashboard.js; production-copy byte equality and all other package file equality assertions remain in place. No controller, CSS, worker, storage, permissions or RPC changes. CI pending.

### Этап 4.8d — isolate Dashboard editor controller

- Extract native editor event handlers, draft mapping, preview, profile and preset operations into dashboard-editor-controller.ts. Scope field lookup to the dialog; inject current state, typed profile/preset operations and the existing awaitable refresh. Dashboard retains privacy-checked RPC and card actions. No form, CSS, storage, worker or permission change.
- Extend the installed controller regression to change the delay, apply the persisted preset and verify restored delay and iteration limit for both Vanilla and Vue. Existing lifecycle and revocation tests remain. New CI pending.

### Этап 4.9a — isolated Dashboard queue and journal

- Add test-only Vue queue form and journal projection using the existing markup and CSS. Native form constraints and submit conversion remain unchanged; the journal renderer receives display strings only. Extend the frozen Vanilla comparison by 18 queue and 24 journal scenarios, plus valid/invalid submit and close interactions. No production code change; CI pending.

- Installed Dashboard controller regression additionally saves queue limit 3 and stagger 2.5 s, checks persisted MANAGER LIST values (3 / 2500 ms), and verifies invalid limit 0 is rejected by native validation without changing the saved configuration. Applies to both Vanilla and Vue packages. No runtime changes; CI pending.

### Этап 4.9b — production Dashboard queue and journal cutover (prepared)

- Move queue and journal SFCs into production UI and use the same mount adapter for parity. Remove duplicated production HTML while retaining native form/dialog shells and the frozen test reference. Inject a string-only journal renderer into the shared controller; keep request admission, time formatting and scheduler submission unchanged. Clear journal projection on privacy halt and do not render late results after halt. Assert mounted roots and cleared journal in both installed controller paths. New CI pending; do not activate before prototype parity succeeds.

### Этап 4.10a — Dashboard lifecycle audit

- Audit found that closing the profile dialog on privacy halt did not erase the native draft or saved preset labels. Add a terminal editor halt method: clear field values and selections, preset options, preview, validation errors and editor references; make the dialog inert and ignore subsequent editor actions and late save results. Dashboard also clears the selection set. Existing manager request admission remains unchanged.
- Installed Vanilla/Vue regression now checks cleared editor fields and preset options after revocation, including synthetic input and reset events that must not restore the preview or template. No changes to admitted editing behavior or storage. CI pending.

### Этап 4.10b — Dashboard queue controller boundary

- Extract the native queue form controller into dashboard-queue-controller.ts with ManagerConfig and injected save/refresh/error ports. Preserve the active-field refresh guard, native validation, conversion between seconds and milliseconds and existing privacy-checked CONFIG request. The main controller retains page composition and admission. Existing isolated and installed queue regression gates cover this behavior. No CSS, markup, storage, worker or permissions change. CI pending.

### Этап 4.10c — Dashboard audit checkpoint

- c803023: Verify, Vite, Vue Privacy, Visual and Documentation succeeded. Dashboard parity 12/42/24/18/18/24 (138 total), maxGeometryDeltaPx=0; installed Vanilla/Vue controller passed selection, focus, profile, preset, lifecycle, log, queue, revoke and zero-send checks. Production copy byte equality confirmed (893107 bytes). The earlier Orchestrator restart timeout did not recur; no root cause established.
- 76642c5: Extension Verify passed; final installed editor cleanup and queue controller gate still pending at this checkpoint. The remaining native Dashboard shell and native form adapters are intentional; Vue owns the migrated markup and projections, the page controller owns privacy-checked RPC. Do not mark the entire UI migration complete: Orchestrator still has a native DOM controller.

### Этап 4.11a — Orchestrator task-list projection (prepared)

- Inventory: the native Orchestrator page has a 1279-line controller and a 377-line HTML shell. Separate UI projections first (queue/history, selected task, artifacts, project editor); preserve existing workflow transitions, migration, repository admission, auto-run and verification. Only after parity, introduce Vue components and production adapters.
- Extract task-list projection: pending/terminal order, project lock, next-task admission, labels, selected row and page bounds. Existing native DOM rendering and callbacks are retained. Add three unit tests covering order, failed task blocking, pause label, empty state and page shrink. No Vue cutover, storage, worker or automation changes in this commit. CI pending.

### Этап 4.11b — Orchestrator task-detail projection (prepared)

- Apply exact formatter diff for fdf92cb in 7f90960. No changes to list behavior.
- Extract task-detail presentation: heading, status, workflow, release plan, preflight, auto-run restrictions, recovery choices, verification report, draft-reset decision and manual handoff visibility. Keep DOM rendering and all effects in the original controller; artifacts remain a separate follow-up. Add four unit tests covering draft retention, claimed-step replay restriction, release preflight and terminal/recovery presentation. No storage, worker or transition changes. CI pending.

### Этап 4.11c — Orchestrator artifact projection (prepared)

- fdf92cb: Vite, Vue Privacy, Visual and Documentation passed; Verify failed on formatting. Formatting fix 7f90960 and task-detail presenter 9f8ec7d are now on the refactor branch.
- Extract artifact list, selection and copy-state projections in artifact-presenter.ts. Preserve the existing native select coercion, latest selection on task/step/state change, current selection on refresh, operator labels, empty output and copy availability. DOM adapter retains selected option assignment and clipboard handler. Add three unit tests; no workflow, storage, worker or permissions changes. New CI pending.

### Этап 4.12a — Orchestrator project editor model (prepared)

- Extract cloned workflow drafts and start-role ordering, agent summary, transition choices and workflow filename normalization into project-editor-model.ts. Native form fields and handlers remain in the controller. Preserve the existing correction-target restriction and display labels. Three new unit tests cover cloning, live summaries and workflow choices. No repository, workflow execution or permission change; CI pending.

- e81e926 Verify reached unit tests after successful formatting/build checks. Ten new Orchestrator assertions failed: VM-created arrays/records have different prototypes, and the isolated editor fixture lacks the browser structuredClone global. Keep strict value comparisons by cloning returned records into the host realm (as in Dashboard tests), use host Array.from for primitive lists, and inject the native structuredClone only into the editor-model fixture. No production changes or assertion removal. Rerun pending.

### Этап 4.12b — Orchestrator project editor controller (prepared)

- Move the native project editor and agent form into a root-scoped controller, retaining the existing native validation, details accordion, ordering, role editing, workflow options and save payload. Main page keeps privacy admission, busy lock, repository save and refresh. Shared native DOM helpers remain page-local. Clear editor draft and stop late chat-list projection on privacy halt; do not apply a late project selection after halt. Existing installed Orchestrator regressions must pass before further cutover. No storage, worker or automation changes.

### Этап 4.12c — Orchestrator task view boundary (prepared)

- Extract native task list, detail and artifact DOM projection to task-view.ts. Root-scoped rendering and selection callback are separate from repository reads, pagination ownership, auto execution and privacy admission. Preserve existing labels, visibility, draft-reset decision and native selection semantics. The main page still imports the element helper for the migration report link. No workflow, storage, worker or permissions change. This adapter is the migration boundary for Vue task components; installed native and module candidate checks remain required.

- b216ef6: Verify stopped at two Prettier differences in the corrected test assertions; Vite Probe passed. Apply the exact formatter diff. Editor and task-view boundaries are prepared on top of the test fixes, with all assertions retained. The next Verify must confirm the actual unit-test results.

### Этап 4.13a — isolated Orchestrator task-list Vue parity (prepared)

- ffad8ea: Vite, Vue Privacy, Visual and Documentation passed; Verify stopped at formatting in the two extracted controllers. Exact diff applied in 0ab411a.
- Introduce an explicit TaskRowsMount port with the unchanged native row renderer still used in production. Add isolated Vue task-list SFC and native/Vue fixture with real task projections and production HTML/CSS. Compare 42 cases (three widths, two themes, seven queue/history/selection scenarios), page bounds, DOM attributes, style and exact geometry, and selection callbacks. Check the SFC with vue-tsc. No Vue production cutover or worker/automation change. CI pending.

### Этап 4.13b — isolated Orchestrator task detail (prepared)

- 0ab411a: all five workflows passed, 578/578 unit tests including the extracted Orchestrator models; 6019b94 task-list probe activated.
- Introduce TaskHeaderMount, preserve native production header renderer, and add prototype OrchestratorTaskDetail.vue using original detail markup (no extra layout wrapper). Vue owns the heading, status, metrics, revision/release text, prompt and workflow projection; remaining native form controls keep their current controller, validation and draft-reset semantics.
- Extend the isolated browser fixture with 60 detail cases across widths/themes, including preflight, claimed auto step, manual/auto handoff visibility, blocked/rotation, verification and terminal states. Assert unchanged drafts on same step and reset on next step; original task disclosure remains open on same-step refresh. No production Vue cutover or runtime/worker/storage changes. New CI pending.

### Этап 4.13c — isolated Orchestrator project editor shell (prepared)

- Apply exact formatter diff for the list scenario loop from 6019b94. Add static OrchestratorProjectEditor.vue, preserving the original native form, field constraints and layout. The existing root-scoped controller owns agent cards and draft state; do not introduce a second reactive owner yet.
- Extend the shared isolated fixture with 18 editor snapshots (new, existing, membership-confirmed across three widths and two themes), plus edit/reorder/add/remove/cancel, persisted payload shape, version, native validity and open-role retention assertions. Stub tab discovery; no real repository write or ChatGPT access. Production remains native. CI pending.

### Этап 4.13d — isolated Orchestrator artifact options (prepared)

- Apply formatter output from 397a68c in 95ec30d. Introduce ArtifactOptionsRender and retain native implementation as the production default. Vue prototype renders only option nodes synchronously into the existing select; selected value, output and copy availability remain controlled by the original native adapter. This preserves DOM coercion and prevents deferred Vue updates from racing value assignment.
- Add 24 artifact snapshots (empty, single, multiple and next-step, across three widths and two themes), plus selected-value persistence, reset to newest on step change, copy availability and legacy invalid-selection coercion. No runtime, storage, worker or permissions change. CI pending.

- 397a68c: Vite and Visual passed; Verify failed on formatting (95ec30d fixes exact diff). The extended Vue browser fixture reached final snapshot equality, after its individual behavioral assertions, but geometry differed. Preserve strict equality; persist both snapshots before comparison and report exact scenario and node index on failure. No geometry tolerance or production cutover until the mismatch is resolved.

### Этап 4.13e — explicit disclosure geometry parity (prepared)

- 10b8371: Verify, Vite, Visual and Documentation passed. Vue probe reached final strict snapshot comparison and failed at detail-800-light-queued node 9 (width 768 versus 288, height 43.5 versus 63). In the original detail markup this is the pre element within the closed original-task disclosure. Hypothesis: Chromium retains an unpainted layout box from a prior viewport. Compare both explicitly closed and opened disclosure states; retain all DOM content, attributes, computed styles and visibility assertions, and require exact rectangles for every visible node. Opening exposes the original task and available recovery form to full geometry comparison. No numerical tolerance, CSS or runtime change. Expected 120 detail cases, 204 total. CI pending; root cause remains to be verified.

### Этап 4.14a — installed Orchestrator Vue controller probe (prepared)

- Separate orchestrator-controller.ts from the native composition root; inject rows/header/artifact rendering ports and optional UI teardown. The native entry continues to use native adapters. Share the Vue mount implementation between parity and installed probe; explicitly unmount artifact options and all Vue apps on privacy halt before removing the page DOM. No storage, worker, business transitions or automatic submission changes.
- Build a disposable package replacing only orchestrator.js via Vite; compare every other package file byte-for-byte, check source/dependency boundaries against the native graph and verify package size and ZIP audit. No test globals in the audited bundle. The installed browser harness uses a separate test-only Vue entry with the existing diagnostics, and asserts actual Vue mount targets in the normal and protected tests. Reuse the full native/transport/Smart Task/protected runtime regression suite. Production build remains native; CI pending.

### Этап 4.14b — artifact snapshot text semantics (prepared)

- df5c6a7: Verify, Vite, Visual and Documentation passed. The strict comparison reached the artifact cases after the 42 list and 120 detail cases, including explicit open/closed geometry. It failed on artifact-320-light-queued node 0: the Vue template removes indentation-only text nodes between child elements, producing a different concatenated section textContent. Compare direct text per element (the same strategy already used by detail/editor snapshots), retaining option labels, values, visibility, selection, read-only state and exact geometry. No CSS or production behavior changes. Rerun pending.
- The isolated installed Vue controller probe is prepared in fe3fb39; the regular entrypoint remains native. Do not cut over the release package until the parity and installed runtime gates are green.

### Этап 4.14c — freeze Vanilla reference and verify detached Vue roots (prepared)

- Preserve the original Orchestrator HTML byte-for-byte in tests/browser/orchestrator-vanilla.html. Use it for the Vanilla parity fixture independently of subsequent production HTML shell changes; the Vue fixture still uses the built page.
- Strengthen installed protected Vue regression: retain handles to all three mounted roots, seed an unsaved handoff fixture, and assert after revocation that roots are detached and contain no child nodes, in addition to the existing main-empty, notice-history, denied-RPC and network assertions. Trigger Vue probe on changes to the installed harness and frozen HTML. No runtime changes, no release cutover; CI pending.

### Этап 4.15a — Orchestrator production Vue cutover

- ac5672c: all five workflows passed after Vite Probe rerun. Vue parity 204/204 cases (42 list, 120 detail, 18 editor, 24 artifact), exact visible geometry (0 px). Installed Vue runtime and protected migration/revocation/restart/uninstall checks passed. Candidate package 945986 bytes vs 896249 native (+49737); audited ZIP passed. Initial Vite restart timeout did not recur on the same-revision rerun; root cause remains unconfirmed. No test or timeout relaxation.
- Move verified SFCs and mount adapter into src/app/orchestrator/ui; use Vue composition root for the fifth extension page and empty editor/detail mount targets. Frozen native markup and native composition root remain test-only. Vite production and experimental graph use an explicit Orchestrator page allowlist, only Vue runtime dependencies, and existing worker-only vault/content-only ChatGPT DOM boundaries. Native installed fixture now builds the actual Vue composition root with its test-only diagnostics. Production-copy probe preserves all files byte-for-byte, compares against frozen native reference; full post-cutover CI and teardown assertions still required. No runtime/business/storage/permission changes.

### Этап 4.15b — isolate native Orchestrator reference

- 004366a production cutover: 204/204 visual cases, 0 px delta; installed protected regression confirmed detached and cleared Vue roots. Production package 933812 bytes versus 896249 native (+37563), audited ZIP passed. Visual, Vite and Documentation passed. Verify stopped on formatting; the second installed Vue runtime check timed out at the previously observed restart consent RPC. Root cause remains unconfirmed.
- Move the three old native render adapters unchanged into the test-only vanilla-view.ts. Require an explicit artifact renderer from both production and fixture composition roots; no default native fallback in runtime. Preserve native form controllers, Vue unmount behavior, the existing independent Vanilla reference and all security checks. Apply exact formatter correction to parity assertion. New CI pending.

- Extend the existing restart failure diagnostic only after the original timeout: record whether the expected worker target exists, whether the worker can answer a bounded read-only probe, whether runtime listeners are registered, and the fixture consent revision/stop marker. No change to restart timing, retry behavior, assertion, runtime code or admission policy. The intermittent failure is not considered resolved until its cause is verified.

### Этап 5.1 — explicit browser entrypoints

- aa53867: Visual, Vite, Vue Privacy and Documentation passed. Orchestrator parity 204/204, 0 px; both installed Vue teardown and protected restart/uninstall checks passed. Package 933724 bytes. Verify stopped on one formatter difference; apply exact diff.
- Introduce src/entrypoints/{background,content,popup,options,dashboard,orchestrator,privacy}.ts as single-import browser bundle roots. Existing App composition roots remain their sole targets; preserve synchronous worker initialization order. Extend graph allowlists, isolation and reverse-dependency checks (Core and App cannot import entrypoints); typecheck all entrypoints. Seven output filenames and the manifest stay unchanged. No state ownership, UI or storage behavior changes. New CI pending.

### Этап 5.2 — tree-shaken entrypoint ownership

- f6ed92b: Documentation passed; four extension workflows stopped before browser tests at the same emitted-ownership assertion for the import-only worker composition root. The source remains in the input graph but esbuild emits no bytes for that file. Keep explicit entrypoints. Verify source reachability/ownership for the four import-only worker/content delegation modules, with no emitted ownership exemption for other modules and no allowance for cross-context emission. Add regression cases for folded roots, missing edges, cross-context imports and missing executable bootstrap. New CI pending.

### Этап 5.3a — shared UI styles

- Move tokens.css, base.css and controls.css unchanged to app/shared/styles, preserving the original Git blob IDs. Keep page-specific styles separate until their page relocation. Update the explicit stylesheet assembly list without changing cascade order, comment filtering or packaged resource paths; test exact equality of dist/ui.css to the ordered source files. Update layer documentation and AGENTS. No CSS rule, manifest or runtime changes. CI pending.

### Этап 5.3b — Privacy view relocation

- Relocate the dedicated Privacy page, SFCs, consent presenter/store, HTML and CSS from app/privacy into app/view/privacy. Preserve unchanged blobs for markup and resources; update only relative imports in presenter/store and references in composition root, graph checks, typecheck, fixture and tests. Introduce explicit page directory mapping in the package builder so packaged names and HTML validation remain unchanged. The shared admission page gate stays in its current location until a separate shared-module relocation. No change to privacy policy, worker admission, state or runtime behavior. CI pending.

### Этап 5.3c — repair relocated standalone Vault fixture

- 967abd8: Verify, Vite and Documentation passed. Visual's standalone Vault persistence job stopped on the old source path for privacy.html before the browser scenario. Reuse pageDirectories.privacy and read common CSS from app/shared/styles. Preserve the same fixture HTML/CSS, worker, assertions and privacy behavior. Vue probe still running at time of preparation.

### Этап 5.4 — Options view and shared admission gate

- Relocate Options to app/view/options, including its page stylesheet. Preserve 19 source blobs unchanged and adjust only external relative imports in options-controller, presenter, settings-form and draft-store; update entrypoint, explicit page-directory mapping, stylesheet assembly, test fixtures, typecheck and graph allowlists. No reactive-state or form behavior change.
- Move the shared admission page gate to app/shared/page-gate.ts with the identical Git blob; update consumers across Options, Popup, Dashboard and Orchestrator, test paths and source ownership rules. Keep consent protocol, stop behavior, privacy revisions and all worker-only boundaries unchanged. Update workflow path filters, AGENTS and layers documentation. Full CI pending.

### Этап 5.5 — Popup view and common theme

- 661020c: Vite, Vue Privacy and Documentation passed. Verify found three stale page-gate declarations and a formatting difference; fix both. Visual native fixture timed out after Chrome restart while privacy access was checking; no page errors. Preserve the admission gate, timeout and assertions. The restart issue is not resolved.
- Move Popup to app/view/popup, including page CSS; preserve 19 Git blobs, adjust external relative imports in seven source modules, update entrypoint, explicit graph, test and type contracts. Move theme.ts unchanged to app/shared/theme.ts, updating production and fixture imports. Keep all seven packaged entrypoints, HTML names, stylesheet order, privacy and runtime behavior. Update docs and workflow path filters. Full CI pending.

### Этап 5.6 — Dashboard view relocation

- Relocate Dashboard to app/view/dashboard, including its page stylesheet. Preserve 21 source blobs unchanged and adjust only external relative imports in five page modules. Update entrypoint, explicit page-directory mapping, stylesheet assembly, Vue graph allowlists, type contracts, browser fixtures and unit tests. Keep all seven packaged entrypoints, native form adapters, frozen reference, selection state, RPC, queue and privacy admission behavior unchanged. No CSS rule or worker change. Full CI pending.

### Этап 5.7 — Orchestrator view relocation

- Relocate Orchestrator to app/view/orchestrator, including its page stylesheet. Preserve nine source blobs and change only external relative imports in eight page modules. Update entrypoint, explicit page-directory mapping, stylesheet assembly, Vue graph allowlists, type contracts, browser fixtures, unit tests and documentation. Remove the now-empty legacy app/styles directory. All five pages now live under app/view. Preserve packaged filenames, native editor adapters, frozen reference, workflow, privacy and worker boundaries. Full CI pending.

### Этап 6.1 — runtime graph boundaries

- 02f7048: Verify reached its formatting gate after passing TypeScript contracts and module candidate. Apply the exact formatter diff in project-editor-model.ts. Other workflows were still running at audit time.
- The source inventory contains 241 files across app, core and entrypoints; app contains only domain, setup, shared and view. All five pages are relocated. Merge import edges from independently compiled contexts without overwriting shared source dependencies. Reject page-local imports from another page, domain, setup or shared, and Vue/Pinia dependencies from Core. Add regression tests for edge merging and forbidden imports that emit no bytes. Preserve existing per-entrypoint output allowlists, Vault and ChatGPT isolation. No production runtime changes. Type-only dependencies and full CI remain to be verified.

### Этап 6.2 — static source dependency boundaries

- 28e51a5: Verify stopped on formatting in the new graph regression; apply its exact diff.
- Pin the existing TypeScript 5.8.3 compiler as a development dependency, with registry integrity in the lockfile. Share boundary rules between runtime metadata and a source checker using the TypeScript AST and Vue SFC parser. Scan all src TypeScript files, declarations and Vue script/script setup blocks, including import/export, import types, literal dynamic imports and reference directives. Use current relative paths and package names; no new aliases. Add negative and positive regression fixtures. Run the source check from npm run verify. No production runtime changes. Full CI pending.

### Этап 6.2a — restore verification gates

- b92b062: Vite and Documentation passed; the candidate package contains 19 files, 933724 bytes and seven entrypoints. Verify stopped on one source-test formatting difference. Vue probe reached the template checker, but npm exec resolved an incompatible TypeScript in its temporary package directory (ERR_PACKAGE_PATH_NOT_EXPORTED). Install the existing exact TypeScript 5.8.3 and vue-tsc 2.2.12 versions together in an isolated runner directory and invoke that binary directly.
- Visual failed before capturing pages: Chrome announced port 42573, but the client connected to port 80. The DevToolsActivePort file was observed before its port line was complete. Wait for a complete valid port line and preserve the original deadline, browser failure handling and visual assertions. Add a regression test for missing, empty, partial and malformed files. No production changes. Full CI remains pending; public API audit follows.

### Этап 6.3a — public Platform Tool contracts

- 5379d33: Extension Verify passed; remaining workflows were running at audit time.
- Export the existing named type contracts from all eight Platform Tool index.ts files without changing factories, adapter implementations or signatures. Migrate the first ten App consumers (automation, manager, chat runtime, worker, three views and shared/privacy admission) to the public Tool and integration entrypoints. Update the public factory and type contract fixtures to use index.ts. Keep implementation fixtures and remaining consumers compatible until the next import audit. No runtime, manifest or permission changes. Full CI pending.

### Этап 6.3b — public API consumers and import guard

- 7b0b0fa: Extension Verify and Vite Probe passed; remaining workflows running at audit time.
- Migrate 34 additional App files to public Platform Tool or ChatGPT/GitHub integration type exports, including Automation Runtime, Smart Task, Sessions, Popup and Orchestrator repository. Require public module entrypoints for cross-module imports, including type-only dependencies, while allowing local implementation imports. Add positive and negative regression coverage. Keep Vault isolation and implementation-specific test fixtures unchanged. No runtime behavior or public signature change. Full CI pending; remaining deep imports, if any, must be resolved from the source graph gate.

### Этап 6.4a — shared platform event subscription

- Extract the identical event subscription primitive and structural EventPort contract from Tabs, Permissions and Alarms into core/platform/event.ts. Preserve synchronous add/remove calls, receiver, original listener identity, event instance, repeated disposal semantics and error propagation. Update only the two UI graph allowlists that include Permissions, TypeScript contracts and documentation. Add focused regression tests; preserve existing tool tests. No permission, automation or RPC behavior change. Full CI pending.
- 583b889: Verify passed formatting, lint and candidate package but source graph detected a remaining deep messaging type import in Privacy. Update both consent-presenter and consent-store to the public entrypoint; retain type-only semantics and the existing Privacy bundle allowlist.

### Этап 6.4b — shared settings preview

- 60beb94: Verify stopped on formatting of one event regression assertion; apply the exact Prettier diff.
- Share identical Options/Dashboard start-preview logic in app/shared/smart-start-preview.ts. Keep page-level entry functions and existing tests; preserve validation precedence, disabled-start text and prompt rendering. Popup preview has different wording and supports multiple templates, so it remains separate. Update the two graph allowlists, type contracts and architecture docs. Add cross-page parity tests. Full CI pending.

### Этап 6.4c — remove transitional compiler inventory

- Source tree at 00eeb8b contains 193 TypeScript files, 37 Vue SFCs and no JavaScript sources. Seven TypeScript files were not explicitly included in the old inventory (they may have been included transitively). Replace the incremental source list with src/**/*.ts, remove transitional allowJs/checkJs and the obsolete JS glob, and cover all app/view Vue SFCs through a single glob. Preserve existing non-source fixture includes, strict compiler options and the Vue shim exclusion. Add a regression check using TypeScript's actual configuration parser for complete source coverage. No runtime or build-output changes. Keep frozen Vanilla references, native form adapters, candidate packaging and persistent-data migrations: these have active test or compatibility responsibilities. Full CI pending.
