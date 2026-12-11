# План публикации в Chrome Web Store

Актуализация: 2026-12-11. Базовый релиз: 4.3.0. Статус: техническая подготовка и черновики готовы к итоговому решению владельца; публичный релиз заблокирован. Следующий этап — решение о допустимом публичном объёме, проверка имени и утверждение юридических документов; параметры издателя получены. Этот план заменяет прежний 11-этапный план. Новые функции заморожены, версия определяется после финальных проверок.

## Область и решения

- Цель — готовность распространяемого расширения и карточки к модерации Chrome Web Store (CWS), не общий аудит репозитория.
- Основание: [аудит 4.3.0 и анализ пяти опубликованных аналогов](chrome-web-store-audit-4.3.0.md). Актуальные выводы по аналогам имеют приоритет над прежними оценками.
- Сохранять Auto Continue, Smart Task, Multi-Chat Manager и AI Orchestrator Beta в допустимом объёме. Не удалять функции из-за неподтверждённых предположений; изменения обосновывать конкретными правилами и фактическими рисками.
- Наличие аналогов снижает неопределённость модерации, но не подтверждает соответствие их реализации и не даёт разрешения OpenAI на программное извлечение данных. Допустимость распространяемых сценариев остаётся открытой до проверки.
- Не скрывать функции от модерации, не обходить ограничения сервисов, не копировать декларации конкурентов.
- Не включать в обязательную подготовку общий редизайн, полную локализацию, рефакторинг, уменьшение ZIP, GitHub Rulesets, Dependabot, CodeQL, перестройку CI/CD, собственный backend или покупку домена. Возвращаться к ним только при конкретном воздействии на публикацию или по отдельному согласованию.

## Параметры публикации

Решение владельца от 2026-12-10:

- Выбранное публичное название — **ChatForge AI**. Окончательная проверка товарных знаков и отсутствия вводящего в заблуждение сходства остаётся открытой: [в CWS существует ChatForge: Organize AI Chats](https://chromewebstore.google.com/detail/chatforge-organize-ai-cha/jeghgmnmhihcoimnekcifnnflggnmmgj). Дополнительное слово AI само по себе не исключает конфликт.
- Публичный издатель — Djakuzi, независимый разработчик (физическое лицо). Юридическое имя, применимые сведения издателя и статус Trader/Non-Trader подтверждает владелец, без предположений о правовом статусе.
- Выбранный контакт поддержки и конфиденциальности — djakuzi.support@gmail.com. Регистрация и доступ к ящику подтверждены владельцем 2026-12-11; верификация в Developer Dashboard ещё не проверена.
- Сайт — существующий [GitHub Pages](https://djakuzi.github.io/ChatForgeAI/docs/). Планируемый стабильный URL политики: https://djakuzi.github.io/ChatForgeAI/docs/legal/privacy-policy/ (не считать опубликованным до проверки). Репозиторий переименован владельцем в ChatForgeAI 2026-12-11. Отдельный сайт, платный домен и backend не требуются. Новые URL Pages требуют публикации сборок main и development и проверки доступности.
- Документы остаются проектом версии 1.0; дату вступления в силу определить при утверждении. Согласие не активировать до действующей политики и финальных проверок.

## Подтверждение параметров владельцем — 2026-12-11

Владелец уточнил публичное название: **ChatForge** (без AI), издатель Djakuzi, физическое лицо. Это новое предпочтение имени, не подтверждение исключительных прав. В текущем runtime и документации ещё используется ChatForge AI; не выполнять повторное переименование всех файлов до выбора окончательного проверенного имени. GitHub-репозиторий ChatForgeAI и его URL не менять. Существующее расширение ChatForge: Organize AI Chats остаётся причиной отдельной проверки.

| Параметр | Решение |
| --- | --- |
| Цена | Бесплатно, без монетизации |
| Распространение | Все доступные в Dashboard страны, с учётом применимых требований |
| Характер деятельности | Личный проект / хобби, вне заявленной коммерческой деятельности |
| Контакт | djakuzi.support@gmail.com, регистрация и доступ подтверждены владельцем; подтверждение Google не проверено |
| Поддержка | До 90 дней после закрытия частного обращения, кроме обоснованного продления по закону/спору |
| Trader / Non-Trader | Предварительно Non-Trader по сообщённым обстоятельствам; окончательная самостоятельная декларация в Dashboard не выполнена |

[Правила Trader/Non-Trader](https://developer.chrome.com/docs/webstore/program-policies/trader-disclosure) требуют достоверной самостоятельной декларации. Бесплатность и статус физического лица не являются самостоятельным доказательством. Юридическое имя, юрисдикция и обязательные сведения контролёра остаются отдельным вопросом: не размещать удостоверения, домашний адрес или другие лишние персональные данные в публичном PR. Сведения, которые обязаны быть в действующей политике, определить по применимому праву, а данные верификации вводить в соответствующие поля Google.

Владелец подтвердил срок хранения обращений, но процесс ручной очистки Gmail и основания обработки ещё не проверены. Публичные GitHub Issues не имеют обещанного общего срока 90 дней; их удаление/редактирование зависит от возможностей GitHub. Не обещать автоматическое удаление или физическое уничтожение копий у провайдеров.

Контрольная ревизия плана [24b5452](https://github.com/djakuzi/ChatForgeAI/commit/24b5452da6bfe17460e88c74a9cfc63103f8e601) — [Verify](https://github.com/djakuzi/ChatForgeAI/actions/runs/48785837137), [Visual](https://github.com/djakuzi/ChatForgeAI/actions/runs/48785837164), [Docs](https://github.com/djakuzi/ChatForgeAI/actions/runs/48785837145) success. Новые сведения не устраняют CWS-007/008/013, не утверждают политику, не разрешают релиз. Не повторять анкету владельца. Следующее решение — допустимый публичный функциональный объём и проверка имени, затем согласование оставшихся обязательных юридических сведений и даты.

## Итоговая ревизия и единственный оставшийся маршрут

Контрольная ревизия [61280b2](https://github.com/djakuzi/ChatForgeAI/commit/61280b2d4aedb2b5ff065a065804b89b4a83f774) в draft PR #12 (base development, head bugfix/chrome-web-store-readiness). [Extension Verify](https://github.com/djakuzi/ChatForgeAI/actions/runs/48784103740), [Extension Visual](https://github.com/djakuzi/ChatForgeAI/actions/runs/48784103753) и [Documentation Verify](https://github.com/djakuzi/ChatForgeAI/actions/runs/48784104180) — success. Предыдущий Visual fb38b14 отменён, заменён успешной проверкой более новой ревизии. По логу Verify: 302/302 Node-теста, 0 failures, 26 runtime-файлов, dist 460592 байта, фактический development ZIP 149879 байт при бюджете 368640. [Отчёт ZIP](https://github.com/djakuzi/ChatForgeAI/actions/runs/48784103740/artifacts/16522542157); [кандидаты скриншотов — НЕ для отправки](https://github.com/djakuzi/ChatForgeAI/actions/runs/48784103753/artifacts/16523380163). Это доказательства текущей черновой ревизии, а не сертификат соответствия или результаты финальной версии.

### Что больше не нужно повторять

Переименование, перенос логотипов, миграция основных URL, разработка Vault и lifecycle согласия, базовые миграции и удаление, изоляция regression fixture, strict cutover fixture, релизный барьер, автоматический ZIP-аудит, основные черновики юридических и магазинных материалов и карта отправок реализованы. Не начинать новый общий аудит или рефакторинг; повторять только проверки итогового пакета и конкретных изменений. Ни один CI не доказывает разрешённость автоматизации.

### Ворота выпуска — в порядке зависимостей

| Ворота | Владелец решения | Критерий перехода |
| --- | --- | --- |
| A. Допустимый публичный объём (007/008/013) | Владелец + проверка условий сервисов | Подтверждённое разрешение на используемые интерфейсы и достаточное подтверждение сообщений либо согласованное изменение публичного объёма с проверкой отсутствия недопустимых путей. Сохранение исходников не означает разрешение распространять весь текущий runtime |
| B. Бренд и издатель (009/020) | Владелец | Проверены права на имя и графику, реальный контакт, юридические сведения, Trader/Non-Trader и территории; чувствительные сведения вводятся только в надлежащих приватных полях |
| C. Юридические тексты (001–004) | Владелец утверждает, разработчик сверяет | Политика/раскрытие соответствуют выбранному объёму; утверждены сроки, дата и контакт. Публичный HTTPS URL действующей политики доступен без авторизации |
| D. Production cutover (004–006/014/016) | Разработка | После A–C активировать policy 1.0, отключить draftPreview, задать URL; при необходимости реализовать только согласованные изменения функциональности. Проверить чистую установку, миграции, отказ/отзыв, разрешения, сети, аварийные сценарии и отсутствие неожиданных действий |
| E. Итоговый пакет и материалы (010–019) | Разработка + владелец | Согласовать версию, пройти CI точного SHA, проверить ZIP/хеши и фактическую функциональность, сделать реальные скриншоты и при необходимости promo tile, сверить все декларации и инструкции с этой сборкой |
| F. Dashboard и отправка (020) | Владелец | Проверить аккаунт/2FA, заполнить карточку, Privacy practices, Distribution, Test Instructions и загрузить именно проверенный ZIP. Отправка только по явному согласованию после закрытия блокеров |

A и B могут выполняться параллельно; C зависит от их результата. Для публикации юридических документов до runtime-релиза выбрать отдельный контролируемый docs-only путь, учитывая существующие автоматические release workflow; не выпускать черновой архив ради деплоя Pages. Не активировать политику, не создавать тег, не сливать PR и не отправлять расширение автоматически. Если после утверждения имени изменится бренд, актуализировать только затронутые материалы. Ворота A–C требуют новых подтверждений, которые невозможно заменить ещё одним техническим коммитом.

## Этапы

### 1. Предварительный аудит — завершён

- [x] Аудит исходного кода.
- [x] Аудит правил Chrome Web Store.
- [x] Анализ опубликованных конкурентов.
- [x] Пересмотр рисков.
- [x] Формирование актуального плана.

Результат: [документ аудита](chrome-web-store-audit-4.3.0.md). Это не сертификат соответствия: финальный ZIP, фактическое сетевое поведение, хранилища и Developer Dashboard независимо не проверены.

### 2. Конфиденциальность — реализация на стенде завершена; юридические ворота открыты

- [ ] Уточнить фактические категории данных (CWS-002).
- [x] Проверить безопасность хранения, включая применимые требования к шифрованию (CWS-005): реализация и проверки защищённого режима на стенде завершены; финальный strict production cutover остаётся частью этапа 6.
- [x] Проверить удаление и сроки хранения (CWS-014): выборочное удаление и деинсталляция подтверждены в Chrome fixture; финальная сборка проверяется на этапе 6.
- [ ] Проверить раскрытие обработки и передачи данных, необходимые согласия (CWS-003,004).
- [ ] Подготовить Privacy Policy (CWS-001).
- [ ] Опубликовать Privacy Policy на существующем GitHub Pages (CWS-001).

Юридические документы хранятся в [docs/project/legal](../legal/index.md). Проект версии 1.0 актуализирован, выбранные название, издатель и контакт внесены; CWS-001 не закрыт до согласования окончательного текста и публикации действующей политики. Согласие хранится локально по версии документа; механизм реализован и проверен на изолированном стенде, production policy не активна. Перед релизом нужны согласованная действующая политика, исключение draft preview и финальная проверка первого запуска/отзыва/повторного согласия.

Подготовлена [рабочая карта потоков данных и деклараций Privacy practices](chrome-web-store-privacy-practices.md). CWS-002/003/004 остаются открыты до проверки финального архива, классификации спорных категорий, утверждения раскрытия и проверки активного consent. Результат: карта потоков данных, подтверждённые категории Privacy practices, политика конфиденциальности и перечень только необходимых исправлений. Не заявлять, что данные не обрабатываются, лишь потому что отсутствует собственный сервер.

### 3. Соответствие функциональности

[Целевой аудит функциональности](chrome-web-store-functional-audit.md) и карта отправок подготовлены. Защитные проверки и регрессионные тесты проходят на контрольной ревизии; CWS-006 требует финальной проверки, CWS-007/008 требуют решения по публичному объёму.

- [ ] Зафиксировать остаточный риск допустимости автоматизации и извлечения ответов по правилам CWS и условиям OpenAI отдельно (CWS-007).
- [ ] Проверить существующие защитные механизмы, остановку и отсутствие обхода ограничений (CWS-006).
- [ ] Проверить Smart Task: динамические отправки, запросы подтверждения, защитные маркеры (CWS-008).
- [ ] Проверить AI Orchestrator: передача контекста, согласие, удалённая логика, подтверждение действий (CWS-008,013).
- [ ] Проверить Retry: обычные временные ошибки vs ограничения сервиса (CWS-006).
- [ ] Обосновать Single Purpose и вспомогательную роль GitHub verification (CWS-011).

Решение владельца от 2026-12-10: сохранить текущую функциональность Auto Continue, Smart Task, Multi-Chat Manager и Orchestrator; не менять архитектуру или UX только на основании неоднозначной трактовки. Раскрывать функции модераторам полностью и реагировать на конкретные замечания. Допустимость программного извлечения Output по условиям OpenAI не подтверждена; одобрение CWS не подтверждает разрешение OpenAI. Этот риск остаётся открытым (CWS-007), не объявлять его закрытым или гарантировать публикацию.

Результат: подтверждённые допустимые сценарии, закрытые блокеры, точечные исправления при необходимости. Проверки на безопасных фикстурах и разрешённых пользовательских сценариях; не запускать неподтверждённую автоматизацию ради теста. Не считать обязательными ручной клик каждой заранее согласованной отправки, переход на API или удаление модулей без конкретного основания.

### 4. Брендинг

- [x] Выбрать самостоятельное название (CWS-009): владелец выбрал ChatForge AI; правовая проверка остаётся отдельной задачей.
- [ ] Проверить товарные знаки и корректность упоминания совместимости с ChatGPT (CWS-009).
- [x] Обновить название и описание manifest (CWS-010): текущий исходник и CI; сверка итогового объёма в воротах E.
- [x] Обновить название в интерфейсе (CWS-009).
- [x] Обновить публичную документацию и раскрытие независимости продукта (CWS-009): текущая ветка; публикация сайта отдельно.
- [ ] Проверить права на иконку и графические материалы (CWS-009).

Репозиторий переименован владельцем в ChatForgeAI; внутреннее имя npm-пакета сохранено. Глобальный редизайн не требуется.

### 5. Материалы магазина

- [ ] Подготовить краткое описание (CWS-010,017).
- [ ] Подготовить подробное описание всех доступных функций, включая Beta (CWS-017).
- [x] Подготовить иконку 128×128 (CWS-017): перенесена из PR #13; права и финальная визуальная проверка открыты.
- [ ] Подготовить 1–5 реальных скриншотов окончательной сборки, предпочтительно 1280×800 (CWS-018).
- [ ] Подготовить обоснования activeTab, scripting, storage, alarms и optional host permission (CWS-012).
- [ ] Подготовить Single Purpose, Privacy practices, Limited Use и remote code disclosure по фактам (CWS-002,011,013).
- [ ] Подготовить Test Instructions с описанием всех функций и требований авторизации (CWS-019).

Категория, язык и контактные сведения — при заполнении карточки. Для small promo tile 440×280 официальные инструкции расходятся; подготовить материал или подтвердить, что Dashboard не требует его. Marquee, видео и полная английская локализация не входят в обязательный объём без конкретного требования. Перепроверить текущие требования Google к материалам перед отправкой.

### 6. Финальная проверка

- [ ] Проверить заявленную функциональность окончательной сборки (CWS-016).
- [ ] Запустить существующие тесты на финальной ревизии (CWS-016).
- [ ] Проверить аварийные сценарии, включая rate limit, CAPTCHA, авторизацию, неизвестную ошибку, неопределённую отправку, смену чата и Stop (CWS-006,016).
- [ ] Проверить отказ/отзыв разрешений и отсутствие вмешательства на неподдерживаемых сайтах (CWS-012,016).
- [ ] Проверить финальный ZIP: manifest в корне, состав файлов, секреты, локальный код, SHA-256 (CWS-015).
- [ ] Установить финальный архив в чистый Chrome, проверить первый запуск (CWS-015,016).
- [ ] Определить релизную версию после закрытия блокеров; подготовить итоговый архив именно этой версии.

Существующие исторические доказательства: 131/131 тестов, успешный production build, visual checks и native popup в CI версии 4.3.0. Браузерные проверки автоматизации проводились на фикстурах. Это не заменяет финальную проверку архива.

### 7. Публикация

- [ ] Проверить настройки аккаунта разработчика, контактные данные и 2FA (CWS-020).
- [ ] Загрузить проверенный ZIP (CWS-015,020).
- [ ] Заполнить Store listing и проверить предпросмотр (CWS-017,018,020).
- [ ] Заполнить Privacy practices и указать публичную Privacy Policy (CWS-001,002,020).
- [ ] Настроить Distribution (CWS-020).
- [ ] Добавить Test Instructions (CWS-019,020).
- [ ] Отправить на модерацию только после закрытия блокеров и явного согласования публикации.

Одобрение Google не гарантируется. Если модератор запросит изменения, документировать точное основание и исправлять конкретное несоответствие.

## Реестр задач публикации

P0 — приоритетные вопросы до отправки; P1 — подготовка и проверки. Это задачи, а не установленные нарушения политики.

| ID | Задача | Приоритет | Статус |
| --- | --- | --- | --- |
| CWS-001 | Создание и публикация Privacy Policy | P0 | Черновик 1.0 готов; утверждение, публикация и проверка URL открыты |
| CWS-002 | Аудит и заполнение Privacy practices | P0 | Карта данных и черновики деклараций готовы; финальная сверка и Dashboard открыты |
| CWS-003 | Раскрытие обработки пользовательских данных | P0 | Тексты раскрытия и UI обновлены; утверждение и финальная сверка открыты |
| CWS-004 | Проверка согласия на передачу данных | P0 | Consent, отзыв и strict cutover проверены на стенде; активация и проверка production открыты |
| CWS-005 | Проверка безопасности хранения данных | P0 | Реализация и стендовые проверки завершены; финальный cutover в CWS-016 |
| CWS-006 | Проверка остановки при ограничениях сервиса | P0 | Fail-closed, Retry и challenge-проверки добавлены; CI зелёный, финальные разрешённые браузерные сценарии открыты |
| CWS-007 | Проверка допустимости автоматизации и извлечения ответов | P0 | Блокер решения: допустимость программного извлечения Output не подтверждена |
| CWS-008 | Проверка динамических отправок Smart Task и Orchestrator | P1 | Карта всех путей отправки готова; решение о публичном объёме и подтверждении содержания/назначения открыто |
| CWS-009 | Независимый брендинг | P1 | Бренд, 11 ассетов и публичные URL обновлены; права на название/графику и финальная визуальная проверка открыты |
| CWS-010 | Актуализация manifest и описания | P1 | Manifest обновлён; текущий CI зелёный, окончательная сверка после решения о функциональности |
| CWS-011 | Обоснование Single Purpose | P1 | Черновик Single Purpose готов; финальная сверка и заполнение Dashboard |
| CWS-012 | Обоснование разрешений | P1 | Черновики обоснований и статическая сверка готовы; финальные проверки выдачи/отзыва и Dashboard |
| CWS-013 | Проверка удалённой логики Orchestrator | P1 | Статический анализ и скан ZIP выполнены; полный анализ потоков исполнения и публичного пакета открыт |
| CWS-014 | Проверка удаления пользовательских данных | P1 | Стендовые проверки завершены; финальная проверка в CWS-016 |
| CWS-015 | Проверка финального production ZIP | P1 | Автоматический аудит чернового ZIP прошёл; production ZIP не создан |
| CWS-016 | Финальное функциональное тестирование | P1 | Текущий CI зелёный; production cutover и финальная функциональная проверка открыты |
| CWS-017 | Подготовка карточки магазина | P1 | Черновики RU/EN, поля и иконка готовы; окончательная сверка и Dashboard |
| CWS-018 | Подготовка скриншотов | P1 | CI экспортирует стендовые кандидаты; финальные скриншоты и small promo tile открыты |
| CWS-019 | Подготовка инструкций модератору | P1 | Черновик Test Instructions готов; проверка разрешённых сценариев и финальный текст открыты |
| CWS-020 | Заполнение Developer Dashboard | P1 | Параметры владельца получены; декларация Non-Trader, верификация, 2FA, заполнение Dashboard и отправка открыты |

## Подтверждённое состояние CWS-005

На ревизии [8e7cd2a](https://github.com/djakuzi/ChatForgeAI/commit/8e7cd2a13f85e61ab8b4064ef80a77516f4500b2) все три CI прошли: [Verify — 288/288](https://github.com/djakuzi/ChatForgeAI/actions/runs/48605627872), [Visual](https://github.com/djakuzi/ChatForgeAI/actions/runs/48605627773), [Docs](https://github.com/djakuzi/ChatForgeAI/actions/runs/48605627763). ZIP 127 028 / 368 640 байт. Защищённые глобальные настройки, постоянные коллекции менеджера, журнал Smart Task и Orchestrator подключены к worker-only Vault при положительной ревизии. Браузерные фикстуры подтвердили миграцию, восстановление, отзыв согласия и READY gate. Ограничения: физическое исчерпание диска не тестировалось, лимит шифрований общий, автоматическая ротация ключей не реализована, strict production policy пока выключена. Детали — [архитектура платформы](../../apps/extension/architecture/sections/platform.md). Последующие сообщения о ресурсных ошибках требуют отдельного зелёного CI. CWS-014 также проверен на ревизии [cb40ec8](https://github.com/djakuzi/ChatForgeAI/commit/cb40ec88bb1fb8ed34f765458ad28b0e24f4eaef): [Visual](https://github.com/djakuzi/ChatForgeAI/actions/runs/48618908552) подтвердил удаление задачи и проекта, сохранение стороннего проекта, штатную деинсталляцию и повторную установку с тем же ID без прежних local keys и трёх IndexedDB, согласие required/revision 0. Verify 290/290 и Docs прошли. Это логическое удаление в тестовой сборке, не физическое стирание диска. Следующая задача — утверждение юридических документов и публичного контакта, затем их публикация и strict cutover.

## CWS-011/012 — Single Purpose и Permissions Justification

Дата: 2026-12-11. Проверяемая ревизия: [a782d25](https://github.com/djakuzi/ChatForgeAI/commit/a782d251f646e313b3d4ae265099f29482f686ab). Все три workflow (Extension / Verify, Extension / Visual, Documentation / Verify) завершились success на этой ревизии. Это статическая сверка исходного manifest и отдельных путей реализации, не проверка итогового ZIP и не сертификация.

### Single Purpose — черновик поля Dashboard (EN)

Manage ChatGPT conversation workflows through configurable conversation continuation, task tracking, multi-chat session management, and coordination of related tasks across selected chats.

Auto Continue, Smart Task, Multi-Chat Manager и AI Orchestrator Beta служат управлению задачами в диалогах ChatGPT. GitHub verification является вспомогательной проверкой публичных метаданных репозитория, CI и релиза для связанной задачи; не позиционировать как отдельный универсальный менеджер GitHub. Бета-статус не исключает функциональность из проверки или раскрытия. В подробном описании отдельно раскрыть автоматические отправки и передачу контекста между назначенными чатами, чтение DOM и запросы GitHub API. Окончательная оценка единства назначения зависит от фактического публичного набора функций. CWS-007/008/013 не закрываются этим обоснованием.

### Permissions justification — черновики полей Dashboard (EN)

Исходник: `apps/extension/manifest.json`, MV3, четыре обязательных разрешения и одно опциональное разрешение хоста.

| Поле | Текст для Dashboard | Основание в коде |
| --- | --- | --- |
| activeTab | Provides temporary access to the active tab when the user opens the extension, allowing it to identify a supported ChatGPT conversation and connect its bundled scripts without requiring persistent site access for single-chat mode. | `src/app/popup/popup.js` 356–375: active tab query, проверка chatgpt.com, определение маршрута, executeScript. Само разрешение не ограничено доменом; ограничение реализовано приложением. |
| alarms | Schedules queued multi-chat session operations when the Manifest V3 service worker may be suspended. A one-shot alarm provides a fallback for in-memory scheduling and is cleared when no eligible queued operation remains. | `src/platform/chrome/sessions.js` 153–177, 595: arm, chrome.alarms.clear/create/onAlarm; обычный таймер не переживает приостановку worker. |
| scripting | Injects bundled settings and content scripts into supported ChatGPT tabs to read conversation state, connect controls, and perform configured conversation actions, including message preparation and sending. | `src/app/popup/popup.js` 367–370; `src/platform/chrome/sessions.js` 60–65: executeScript с локальными settings.js и content.js. |
| storage | Stores local extension settings, profiles, consent records and operational state, including session locks and multi-chat queue state, using Chrome Storage so they can be shared across extension contexts. | `src/platform/chrome/background.js` 12, 61–76, 292, 336; `src/platform/chrome/sessions.js` 18–29; `src/app/popup/popup.js` 346–352. IndexedDB/Vault — отдельный механизм хранения, не причина для разрешения storage. |
| Host permission: https://chatgpt.com/* (optional) | Requested when the user enables multi-chat access, allowing the extension to identify and connect to supported ChatGPT conversations across tabs, including inactive tabs, and manage selected workflows without opening the popup on each tab. | `src/app/dashboard/dashboard.js` 361, 552; `src/platform/chrome/sessions.js` 43–65, 198, 230, 368, 577–578: query, injection, grant checks and revocation listener. |

activeTab и опциональный хост не следует автоматически считать дубликатами: первый обеспечивает временный доступ к текущей вкладке по действию пользователя, второй — доступ к нескольким вкладкам после отдельного запроса. При финальной проверке подтвердить, что single-chat работает без выдачи optional host, а multi-chat не запускается без соответствующего grant. Не добавлять постоянный доступ ко всем сайтам, разрешения tabs, cookies, history, webRequest или clipboardRead для будущих возможностей.

В manifest нет отдельного разрешения api.github.com. `src/integrations/github/release.js` выполняет GET с credentials omit и redirect error; не добавлять host permission только ради описания этой функции. Проверить реальные разрешённые публичные запросы и поведение CORS на финальном пакете. Отсутствие host permission не означает отсутствия сетевого трафика. См. [Privacy practices](chrome-web-store-privacy-practices.md).

### Проверки перед закрытием CWS-011/012

- Сопоставить итоговый manifest в ZIP с каждым полем Dashboard и фактическим кодом; убрать разрешения, если их необходимость не подтверждается.
- На безопасной фикстуре подтвердить single-chat без optional host, отсутствие подключения к постороннему домену, отказ в выдаче и отзыв optional host, остановку очереди после отзыва, корректную работу alarms при приостановке worker и отсутствие неожиданных отправок.
- Проверить полноту карточки, инструкций модератору и privacy disclosures, включая Orchestrator Beta и GitHub verification; проверить разрешённость публичных сценариев независимо от CWS.
- Уточнить реальные поля Dashboard перед отправкой. Текущие формулировки подготовлены, но не отправлены. CWS-011/012 остаются открыты до финальной сверки и функциональной проверки.

Источники: [Privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy), [Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies), [Troubleshooting violations](https://developer.chrome.com/docs/webstore/troubleshooting), [Declare permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions), [Scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting).

## Перенос брендинга и миграция URL

- 2026-12-11: репозиторий переименован владельцем в djakuzi/ChatForgeAI; PR #12 и #13 сохранены.
- [f2ba4e2](https://github.com/djakuzi/ChatForgeAI/commit/f2ba4e2d63933796de667075c2c4694712f95a47): 11 файлов из PR #13 перенесены по оригинальным blob SHA без слияния в main. Проверка production ZIP, визуального отображения, прав на бренд и товарные знаки остаётся открытой.
- Обновлены основные ссылки README, пользовательской документации, конфигурации Docusaurus, навигационного smoke test и отчёта публикации. Старый URL Pages не считать действующим; новый URL политики остаётся предварительным до публикации и проверки HTTP. Обе ветки сайта должны использовать новый baseUrl перед итоговым deploy.

## Проверка названия и публичное переименование

2026-12-11: предварительный поиск обнаружил [ChatForge: Organize AI Chats](https://chromewebstore.google.com/detail/chatforge-organize-ai-cha/jeghgmnmhihcoimnekcifnnflggnmmgj) в смежной категории и сервисы [chatforge.chat](https://chatforge.chat/) и [chatforge.live](https://chatforge.live/). Сходство названий — риск смешения, а не доказательство зарегистрированного знака или нарушения. Слово AI не гарантирует различимость. Название сохранено по предыдущему решению владельца только в рабочей ветке; полная проверка зарегистрированных и незарегистрированных прав, классов товаров и территорий не выполнена. Перед публикацией нужна проверка [TMview/EUIPO](https://www.euipo.europa.eu/en/trade-marks/before-applying/availability) и [USPTO](https://www.uspto.gov/trademarks/search), при необходимости консультация специалиста. [OpenAI Brand Guidelines](https://openai.com/brand/) обосновывают отказ от прежнего названия; ChatGPT используется для обозначения совместимости, без заявления об официальной связи или использовании API.

В исходном manifest обновлены name, action.default_title и description, в пяти страницах расширения — публичные заголовки; название Auto Continue сохраняется как имя режима. Docusaurus, README и AGENTS используют новый бренд. Внутренние ключи, CSS, имена пакетов, storage и имена release-архивов не переименовываются. CWS-009/010 остаются открыты до проверки прав, CI и окончательной сборки.

## CWS-017/018/019 — материалы магазина и инструкции проверки

Дата: 2026-12-11. Ревизия [1ceb827](https://github.com/djakuzi/ChatForgeAI/commit/1ceb82750a253c72d54f2ed6c09494018322fe3c): [Verify](https://github.com/djakuzi/ChatForgeAI/actions/runs/48776443404), [Visual](https://github.com/djakuzi/ChatForgeAI/actions/runs/48776443538), [Documentation](https://github.com/djakuzi/ChatForgeAI/actions/runs/48776443331) — success. Черновики ниже описывают текущий объём функций, не готовность к модерации. Не отправлять до закрытия блокеров CWS-007/008, утверждения политики и проверки окончательного пакета.

### Store listing — параметры

| Поле | Предлагаемое значение |
| --- | --- |
| Name | ChatForge AI (правовая проверка открыта) |
| Short description | Управление диалогами ChatGPT: продолжение, отслеживание задач и координация нескольких чатов. |
| Category | Workflow & Planning |
| Language | Russian (текущий интерфейс и manifest на русском; EN-тексты ниже только рабочий перевод, не обещание английской локализации) |
| Publisher | Djakuzi; юридические сведения подтверждает владелец |
| Homepage | https://djakuzi.github.io/ChatForgeAI/docs/ |
| Support URL | https://djakuzi.github.io/ChatForgeAI/docs/users/support/ |
| Privacy Policy (Privacy practices) | https://djakuzi.github.io/ChatForgeAI/docs/legal/privacy-policy/ |
| Support email | djakuzi.support@gmail.com |

Публичные URL и email ещё не проверены; не указывать черновую политику как действующую. Не заявлять verified publisher, официальную связь с OpenAI, отсутствие подписки стороннего сервиса, гарантированную доступность или соответствие всем политикам.

### Подробное описание — RU, черновик

ChatForge AI — независимое расширение Chrome для управления рабочими процессами в ChatGPT. Оно объединяет настройки продолжения диалогов, отслеживание задач и управление несколькими чатами в одном интерфейсе.

**Возможности**

- Auto Continue: настраиваемые сообщения продолжения, задержки, лимиты отправок и стоп-слова. После запуска расширение наблюдает за состоянием диалога и при выполнении условий может отправлять сообщения автоматически.
- Smart Task: шаблоны, стратегии и маркеры состояния для отслеживания этапов задачи, паузы и остановки.
- Multi-Chat Manager: управление выбранными чатами, индивидуальные настройки и профили, очередь и ограничение одновременных сессий. Для работы с несколькими вкладками запрашивается отдельный доступ к chatgpt.com.
- AI Orchestrator (Beta): проекты, роли, задачи, ручная передача результатов и экспериментальная автоматическая цепочка с переносом контекста между назначенными чатами. Доступна вспомогательная проверка публичных метаданных GitHub, CI и релизов. Автоматический режим зависит от открытой страницы Orchestrator.
- Диагностика, журнал событий, светлая, тёмная и системная темы.

**Данные и ограничения**

Расширение читает содержимое поддерживаемых диалогов, обрабатывает промпты, ответы, идентификаторы чатов и состояние задач. Настройки, история сессий и данные проектов хранятся локально. Сообщения и контекст передаются ChatGPT через веб-интерфейс; при автоматической цепочке контекст может формироваться из предыдущих результатов. При проверке GitHub отправляются публичные идентификаторы репозитория и проверяемой ревизии. Экспорт и копирование могут содержать конфиденциальную информацию. Подробнее — в политике конфиденциальности.

Для работы с чатами нужен доступ к ChatGPT и соответствующее право использования функций стороннего сервиса. Расширение не предоставляет подписку ChatGPT, не гарантирует завершение задач и не предназначено для обхода ограничений. Остановка прекращает локальную автоматизацию, но не отменяет уже переданные запросы. Экспериментальные функции и совместимость зависят от интерфейса сайта.

ChatForge AI разработан Djakuzi и не является официальным продуктом OpenAI или GitHub.

### Detailed description — EN, working translation only

ChatForge AI is an independent Chrome extension for managing ChatGPT conversation workflows. It combines configurable conversation continuation, task tracking and multi-chat session management.

Auto Continue supports continuation messages, delays, send limits and stop phrases. Once started, it observes conversation state and may send messages automatically when configured conditions are met. Smart Task adds task status markers, templates and pause/stop controls. Multi-Chat Manager provides selected-tab management, individual profiles and a bounded session queue; access to multiple ChatGPT tabs requires an optional site permission. AI Orchestrator (Beta) coordinates related tasks across assigned chats, with manual handoffs and experimental automatic chains that transfer context from earlier results. Optional GitHub checks inspect public repository, CI and release metadata. Automatic chains require the Orchestrator page to remain open. Diagnostics and light, dark and system themes are available.

The extension reads supported conversation content and processes prompts, responses, chat identifiers and task state. Settings, session history and project data are stored locally. Messages and selected or automatically assembled context are sent to ChatGPT through its web interface. Optional public GitHub checks send repository and revision identifiers to GitHub. Exports and copied reports may contain private information. See the privacy policy for details.

Access to ChatGPT and permission to use the relevant service features are required. No ChatGPT subscription is included. Task completion is not guaranteed. The extension must not be used to circumvent service restrictions. Stopping local automation cannot undo requests already sent. Experimental features depend on the website interface.

Developed independently by Djakuzi; not an official OpenAI or GitHub product.

### CWS-018 — план графики

| Порядок | Материал | Содержание |
| --- | --- | --- |
| 0 | Store icon 128×128 PNG | apps/extension/assets/icon-128.png из PR #13; проверить прозрачность, визуальный вес, контраст и итоговый ZIP |
| 1 | 1280×800 | Popup в поддерживаемом чате: состояние, управление и параметры |
| 2 | 1280×800 | Smart Task: шаблоны, стратегия и маркеры |
| 3 | 1280×800 | Multi-Chat Manager: выбранные чаты и очередь |
| 4 | 1280×800 | AI Orchestrator Beta: проекты, этапы и ручная передача |
| 5 | 1280×800 | Settings / Privacy: локальные параметры и действующее управление согласием |
| 6 | 440×280 PNG/JPEG | Small promo tile, на случай требования Dashboard |
| 7 | 1400×560 PNG/JPEG | Marquee, опционально; не блокирует подготовку без требования Dashboard |

Google в [Store listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) называет small promo tile необязательным, но [Supplying Images](https://developer.chrome.com/docs/webstore/images) указывает его как обязательный. Учитывать расхождение: заложить 440×280 и проверить фактическую валидацию Dashboard. Для скриншотов выбрать 1280×800, 1–5 штук. Использовать фактический интерфейс окончательной сборки на нейтральных тестовых данных; без персональных чатов, токенов, имитации функций, скрытия Beta и обещаний недоступных возможностей. Не подменять реальные снимки генеративными макетами. Не включать материалы магазина и исходные логотипы в runtime ZIP. Скриншоты и promo tile ещё не созданы.

### Test Instructions — EN, working draft

Do not submit these instructions until the production build and permitted test scenarios are confirmed. The UI is currently Russian. ChatForge AI has no separate account. ChatGPT requires its own access; any necessary reviewer test account must be authorized and supplied securely via the designated private Dashboard fields, never in the public repository. No reviewer credentials are currently available.

1. Install the exact submitted package in a clean Chrome profile. Review the privacy notice and check that declining consent blocks processing. If the production policy is not active, the package is not ready for submission.
2. Open a supported conversation with authorized test data, click the extension icon, review settings and inspect Start/Pause/Stop and per-chat profiles. Inspect the continuation text, limits and stop conditions. Use approved test environments for automated sending; do not bypass authentication, limits or safeguards.
3. Inspect Smart Task templates and status markers. Verify pause/stop behavior and that uncertain sends require inspection instead of blind retry.
4. Open the multi-chat dashboard, decline the optional site permission and verify that multi-tab access is unavailable. Grant it only for authorized test tabs; inspect the queue and per-chat settings, then revoke access and verify that queued operations do not start.
5. Open AI Orchestrator (Beta), create a local project/task with synthetic data, assign the intended chat, inspect the prepared prompt and use manual handoff only with authorized destinations. The package also contains an experimental automatic chain that assembles context from previous outputs and sends it to assigned chats; this path must be reviewed and its authorization and confirmation behavior resolved before submission. Do not execute it against a real service without the necessary permission.
6. Inspect optional GitHub verification for public metadata with an approved test repository; no private token is required for the implemented public GET path. Inspect local project history and export controls.
7. Revoke processing consent and verify shutdown, blocked further processing and available data deletion controls. Check unsupported sites, relaunch behavior and the absence of unexpected sends. Report any mismatch with the submitted description.

For the final review, replace unresolved pre-submission notes with verified steps, exact UI labels, authorized access details and known limitations. Do not hide inaccessible features, disable features only for reviewers or provide a different package. General Start does not establish that dynamic future message content can be confirmed. CWS-008 remains open under the [Spam and Abuse policy](https://developer.chrome.com/docs/webstore/program-policies/spam-and-abuse).

### Источники и критерии закрытия

- [Store listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), [Supplying Images](https://developer.chrome.com/docs/webstore/images), [Best Practices / categories](https://developer.chrome.com/docs/webstore/best-practices).
- [Listing Requirements](https://developer.chrome.com/docs/webstore/program-policies/listing-requirements), [Test instructions](https://developer.chrome.com/docs/webstore/cws-dashboard-test-instructions).
- CWS-017: согласовать тексты с финальным функциональным объёмом и manifest, подтвердить контакты и предпросмотр.
- CWS-018: снять и проверить реальные изображения из окончательной сборки, включая контраст и отсутствие персональных данных.
- CWS-019: выполнить инструкции с разрешёнными сценариями в чистом Chrome и подготовить безопасный доступ модератора, если необходим.

## Экспорт кандидатов CWS-018

На ревизии [aaee290](https://github.com/djakuzi/ChatForgeAI/commit/aaee290188abffb088c17ff1046001be2c593cf4) все три CI success; [Visual](https://github.com/djakuzi/ChatForgeAI/actions/runs/48777434465) содержит [архив сравнения](https://github.com/djakuzi/ChatForgeAI/actions/runs/48777434465/artifacts/16519437792). Изображения получены из реального HTML/CSS с фикстурами, а не из финального production-сценария. Native popup и Orchestrator также проверяются установленным расширением с тестовыми данными. Политика остаётся черновой.

Добавлен отдельный артефакт visual workflow `cws-screenshot-candidates-NOT-FOR-SUBMISSION`: пять кандидатов и отдельный справочный экран неактивной политики. Для Dashboard и Settings добавлены снимки viewport 1280×800; остальные копируются без масштабирования, обрезки или дорисовки. JSON фиксирует SHA ревизии, источник, размер, SHA-256, совпадение формата и запрет использования в отправке. Скриншоты не входят в dist/ZIP. Новый CI и визуальная проверка пока не подтверждены. После утверждения публичной конфигурации переснять финальные экраны, проверить содержание и убрать черновые состояния; отдельно подготовить small promo tile при необходимости.

## Юридический контроль перед активацией production policy

Дата: 2026-12-11. [c134d4d](https://github.com/djakuzi/ChatForgeAI/commit/c134d4d28b3106326f47873ca90649ec825601a2) — [Verify](https://github.com/djakuzi/ChatForgeAI/actions/runs/48778099293), [Visual](https://github.com/djakuzi/ChatForgeAI/actions/runs/48778099306), [Documentation](https://github.com/djakuzi/ChatForgeAI/actions/runs/48778099289) success; [кандидаты скриншотов](https://github.com/djakuzi/ChatForgeAI/actions/runs/48778099306/artifacts/16518254230) созданы, не для отправки.

[Обновление правил CWS от 2026-07-01](https://developer.chrome.com/blog/cws-policy-updates-2026), применяется с 2026-08-01: необходимость пользовательских данных для раскрытого single purpose, заметное раскрытие всей обработки и активное уведомление при изменении практик, запрет продуктов для обхода защит AI-сервисов. [Limited Use](https://developer.chrome.com/docs/webstore/program-policies/limited-use) также ограничивает передачу и чтение данных человеком и требует публичного подтверждения соблюдения. Согласие не заменяет эти ограничения.

Уточнены черновики Privacy Policy, Data Disclosure и текст экрана конфиденциальности: автоматическое формирование контекста из предыдущих результатов, ограничения передачи и чтения, уведомление об изменениях. Версия 1.0 остаётся проектом. Не публиковать утверждение о соблюдении Limited Use до проверки и одобрения владельцем.

### Решения владельца перед релизом

| Вопрос | Требуемое подтверждение |
| --- | --- |
| Издатель | Юридическое имя, применимая юрисдикция и сведения контролёра; публичный псевдоним Djakuzi не заменяет обязательные сведения |
| Контакт | Доступ подтверждён владельцем; подтвердить в Dashboard |
| Распространение | Все доступные страны, бесплатный личный проект; предварительно Non-Trader, самостоятельная декларация открыта |
| Поддержка | Владелец утвердил 90 дней для закрытых частных обращений; подтвердить процесс, основания и сведения о провайдерах |
| Права и трансграничная обработка | Определить применимость GDPR, роли, основания, получателей, сроки и гарантии по статьям 5, 6, 12–14 и 44–49; отдельно оценить сайт, поддержку и локальную обработку |
| Бренд | Проверка прав на ChatForge AI и графику |
| Автоматизация | Разрешённость сценариев OpenAI и подтверждение содержимого/назначения динамических сообщений по правилам CWS |
| Политика | Утверждённая версия, дата вступления в силу и публичный проверенный HTTPS URL без авторизации |

Источники: [Privacy Policies](https://developer.chrome.com/docs/webstore/program-policies/privacy), [Disclosure Requirements](https://developer.chrome.com/docs/webstore/program-policies/disclosure-requirements), [Trader disclosure](https://developer.chrome.com/docs/webstore/program-policies/trader-disclosure), [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng). Не запрашивать секреты, удостоверения или учётные данные в публичном PR.

### Последовательность cutover

1. Утвердить допустимый набор публичных функций и юридические тексты; проверить необходимые поля и контакт владельцем.
2. Опубликовать действующую политику на стабильном HTTPS URL отдельно от ещё не выпущенного runtime; проверить доступность без входа.
3. Только после этого изменить privacy-bootstrap.js: версия 1.0, active true, draftPreview false, фактический policyUrl. Не использовать runtime-флаг для обхода допуска и не активировать политику только для модератора.
4. Актуализировать тесты, которые сейчас специально ожидают неактивную политику и revision 0; сохранить отдельные стендовые сценарии миграции, отказа, отзыва, незавершённой остановки и повторного согласия.
5. На финальном пакете подтвердить блокировку обработки до согласия, защиту постоянных данных, отсутствие plaintext fallback, миграцию и сетевые границы, отсутствие автоматического возобновления и удаление данных. Затем сверить Privacy practices и подтвердить Limited Use.

Production bootstrap не изменён; CWS-001/002/003/004 и CWS-007/008 открыты. Новый текст интерфейса требует CI и визуальной проверки.

## Стендовая подготовка production cutover

Добавлен `apps/extension/scripts/privacy-cutover-check.cjs` в Visual CI. Отдельная временная копия dist включает активную тестовую политику fixture-cutover-1, отключает draftPreview и получает зарезервированный несуществующий HTTPS URL privacy-fixture.invalid. Изменения не попадают в исходный bootstrap или распространяемый ZIP. Уникальность подмены проверяется; несовпадение останавливает тест.

Проверяемый сценарий: чистый профиль Chrome, блокировка настроек до согласия, отдельное нажатие «Отказаться» без миграции, «Согласен», повторное открытие Settings, миграция синтетических legacy-настроек с удалением plaintext-копии, отзыв, запрет прежней ревизии, повторное согласие, отказ при появлении plaintext после cutover. Тест использует реальный UI и worker RPC, не открывает ChatGPT и не требует внешней авторизации.

Существующие тесты оркестратора и Vault дополняют это проверками миграции проектов, истории и профилей, отмены сетевого запроса и перезапуска Chrome. Остаются зависимости от draftPreview: native-popup-check, visual-check, orchestrator-check, smart-task и транспортные фикстуры. При окончательном cutover их нужно отделить от реального пакета и проверить release-сборку без подмены. Новый тест ещё не подтверждён CI. Production policy и юридические блокеры не изменены.

## Изоляция регрессионных сборок

На [de53a26](https://github.com/djakuzi/ChatForgeAI/commit/de53a26a4ec74770a5e7824b499e805dd5ce6c0f) три CI success; шаг Verify strict privacy cutover through user controls успешно выполнен в [Visual CI](https://github.com/djakuzi/ChatForgeAI/actions/runs/48779278095/job/149963126095). Тест относится к изолированной копии, не к активированной production policy.

Legacy native popup, Orchestrator, Smart Task и транспортные тесты теперь получают отдельную временную копию через privacy-regression-fixture.cjs. Публичный GitHub probe также работает на отдельной копии и использует каноническое имя репозитория. Все изменения ограничены временной папкой, исходный dist не модифицируется; фикстуры не являются устанавливаемым релизом и не предназначены для реальных чатов. Имя справочного privacy-снимка изменено на privacy-draft-fixture.png.

Strict cutover проверяет временный активный сценарий при черновой политике 0.1. После утверждённой активации версии 1.0 с отключённым draftPreview и ожидаемым публичным URL тот же тест использует неизменённую копию dist. При иных параметрах тест падает, не подменяет production-конфигурацию. Проверка реального URL и окончательной сборки обязательна отдельно. visual-check использует локальные HTML/CSS-фикстуры, vault-browser-check — независимый стенд; они не требуют изменения production bootstrap.

Новый CI ещё не подтверждён. Не считать изоляцию тестов подтверждением разрешённости автоматизации или готовности релиза.

## Защита релизного процесса

Добавлен release-privacy-check.cjs с негативными тестами: источник и dist должны содержать активную policy 1.0, выключенный draftPreview и ожидаемый HTTPS URL; документация должна явно указывать действующий статус и дату, без чернового заголовка. Тестовые policy URL и идентификаторы не допускаются в релизном worker.

Барьер вызывается до релизного ZIP и тега (Repository / Release), повторно на tagged build (Repository / Publish). Перед тегом выполняется strict cutover без изменения production policy. Main development artifact не публикуется при отрицательном результате барьера, но обычный PR CI продолжает проверять черновую ветку. Исторические теги и выпущенные архивы не изменяются; попытка публикации старого неопубликованного тега без нового guard завершается ошибкой. Заголовок будущего GitHub Release использует ChatForge AI.

Проверка статическая и не удостоверяет юридическое утверждение, дату по отношению к текущему времени или HTTP-доступность политики. Не является разрешением на выпуск; CWS-001/004/007/008/015/016 остаются открыты. Перед релизом нужны утверждение владельца и проверка публичного URL. Production bootstrap не изменён. CI новых проверок пока не подтверждён.

## CWS-015 — проверка содержимого ZIP

Предыдущий CI f41fc76: Visual и Documentation success, Extension Verify остановлен на Prettier (release-privacy-check.cjs); применена точная правка из лога. Функциональные тесты этой ревизии не успели выполниться.

Добавлены scripts/cws-package-check.py и cws-package-check-test.py (Python 3.9+ без внешних зависимостей). Проверка существующего ZIP сверяет точный набор путей и байты с dist, отклоняет дубликаты, лишние и отсутствующие файлы, симлинки/нестандартные типы, зашифрованные записи, превышение бюджетов и изменение manifest permissions. Существующий size-budget остаётся источником runtime allowlist. Архив не распаковывается и не исполняется. JSON содержит SHA ревизии, размер, SHA-256 архива и каждого файла, сигналы возможных секретов и удалённого исполняемого кода без раскрытия совпавших значений. Эвристики не заменяют полный аудит и могут давать ложные результаты. PR CI выгружает только отчёт, не черновой ZIP. Release и Publish проверяют фактический архив до тега/публикации.

После утверждения production-конфигурации из apps/extension выполнить npm ci, npm run verify, затем из чистого Git checkout:

```bash
python3 scripts/cws-package-check.py artifacts/cws/ChatForgeAI.zip --create --revision "$(git rev-parse HEAD)" --report artifacts/cws/audit.json
```

Команда создания проверяет release privacy gate, allowlist, чистое дерево и SHA; не перезаписывает существующий архив. Даже успешный результат не устанавливает submission_approved: финальная ручная проверка, правовые блокеры, реальные сетевые сценарии и решение владельца обязательны. Пока политика не активна, создание store-пакета должно завершаться ошибкой. Новый CI и фактический отчёт ещё не подтверждены.

## Команды проверки

Из чистого checkout проверяемой ревизии:

```sh
cd apps/extension
npm ci
npm run verify
npm run visual:check
```

Фиксировать фактические результаты, ревизию, ограничения и непроверенные сценарии. Не считать исторический CI новым прогоном.

## Definition of Done

- [ ] Существующая функциональность сохранена в допустимом объёме.
- [ ] Нет известных нарушений правил CWS.
- [ ] Допустимость распространяемых сценариев по условиям OpenAI подтверждена отдельно.
- [ ] Privacy Policy опубликована.
- [ ] Privacy practices заполнены достоверно.
- [ ] Обработка данных раскрыта пользователю; необходимые согласия получены.
- [ ] Разрешения обоснованы.
- [ ] Single Purpose сформулирован.
- [ ] Брендинг соответствует требованиям товарных знаков.
- [ ] Нет неожиданных отправок и обхода ограничений.
- [ ] Все необходимые тесты проходят.
- [ ] Финальный ZIP проверен.
- [ ] Карточка подготовлена.
- [ ] Скриншоты соответствуют релизу.
- [ ] Инструкции для модератора подготовлены.
- [ ] Developer Dashboard заполнен.

## Ведение плана

Отмечать пункт только после выполнения и доступной проверки; фиксировать доказательства в документе аудита или ссылке на PR/коммит. Открытые вопросы не считать закрытыми по аналогии с конкурентами. Не расширять объём работ без согласования. До финального этапа не повышать версию только ради планирования.

## Официальные источники

- [Chrome Web Store Program Policies](https://developer.chrome.com/docs/webstore/program-policies/)
- [Manifest V3 requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements/)
- [User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
- [Spam and Abuse](https://developer.chrome.com/docs/webstore/program-policies/spam-and-abuse)
- [Privacy practices](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
- [Store listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
- [Test instructions](https://developer.chrome.com/docs/webstore/cws-dashboard-test-instructions)
- [Review process](https://developer.chrome.com/docs/webstore/review-process/)
- [OpenAI Europe Terms](https://openai.com/policies/eu-terms-of-use/)
- [OpenAI Brand Guidelines](https://openai.com/brand/)
