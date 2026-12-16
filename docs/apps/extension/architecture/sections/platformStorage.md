# Platform Tools и защищённые репозитории

Tools предоставляет технические операции; домены App выбирают условия вызова, схему данных, повтор и обработку ошибок.

## Публичные API Tools

| Tool | Операции и ограничения |
| --- | --- |
| Messaging | sendRuntime, sendTab; аргументы, frameId и ошибки не меняются. |
| Tabs | get, query, create, update, onCreated/onRemoved/onUpdated; подписки возвращают отписку. Не выбирает вкладку или route. |
| Scripting | executeScript(details); не знает ChatGPT или условия инъекции. |
| Permissions | contains, request, onAdded/onRemoved; request передаётся Chrome до await, не добавляет origin. |
| Alarms | scheduleOnce, clear, onAlarm; без periodInMinutes. |
| Locking | createSerialExecutor; независимый экземпляр, ошибка не блокирует следующую операцию. Не межконтекстный Web Lock. |
| Storage | createSessionRecord(key); чтение/запись одного ключа, без local и Vault. Только worker bundle. |
| Clipboard | writeText(text); только пользовательское действие, без чтения, fallback и повтора. Popup и Orchestrator. |

App Chat Runtime подключает один автономный content.js для Popup, Manager и Orchestrator. Dashboard сохраняет пользовательский click и проверку consent перед optional host permission. Manager владеет одноразовым alarm multi-chat-queue (минимальная задержка 30 секунд), локальным таймером и serial pump. Storage Tool не определяет ревизии или значения по умолчанию.

## Постоянное хранение

| Репозиторий | Интерфейс | Запись |
| --- | --- | --- |
| Global Settings | GLOBAL_SETTINGS: доверенные UI читают, Options пишет | CAS зашифрованной записи |
| Manager | MANAGER_DATA: Popup получает профиль, Dashboard — историю | Manager, один зашифрованный snapshot |
| Smart Journal | SMART_JOURNAL_VIEW: метаданные попытки и пригодной точки активного чата | Worker, snapshot до 200 записей и CAS |
| Orchestrator | ORCHESTRATOR_DATA после READY | Отдельные записи проектов, задач и индексов |

UI не имеет прямого доступа к Vault. Все рабочие операции требуют актуальной положительной ревизии согласия. Сигналы settingsChangeRevision, managerDataRevision и smartJournalRevision содержат только ревизии; при ошибке сигнала запись может быть сохранена, UI перечитывает состояние.

Lease читает лимит из репозитория Manager. Под storage lock не отправляются сообщения вкладкам. Очередь, tempProfiles и lease остаются в Storage Session. Smart Journal не удаляет неопределённые записи при заполнении; checkpoint с устаревшей или отсутствующей ревизией не восстанавливается. При закрытом admission журнал не расшифровывается даже для очистки точки.

## Миграция

1. Установить маркер и исключить старых writers. Новый Vault/ключи допустимы только до маркера; наличие маркера другого репозитория исключает повторное создание Vault.
2. Сохранить зашифрованную запись и проверить источник, ciphertext и читаемость записи.
3. Только после проверки удалить исходные данные. Manager и Smart Journal используют двухфазные маркеры committing/ready.
4. При конфликте CAS, повреждении записи или утрате ключа остановить переход. Plaintext fallback запрещён.

Глобальные настройки сериализуются в порядке settings-access → settings-migration → vault-storage. Lifecycle отдельно сериализует решения о согласии. Draft revision 0 не инициализирует Vault, не допускается при migration marker и существует только для совместимых тестов.

Orchestrator использует отдельный порционный протокол: [миграция v3](../../orchestrator/sections/migration.md).

## Ограничения

Non-extractable CryptoKey хранится в IndexedDB того же профиля Chrome; шифрование не защищает от кода с доступом к этому профилю. Чтение целого snapshot Manager/Smart Journal на пути lease и UI-опроса требует измерения нагрузки. Ошибки хранения не должны разрешать внешние действия.

[Допуск](./privacyAdmission.md) · [Хранение Manager](../../multiChat/sections/storage.md) · [Хранение Orchestrator](../../orchestrator/sections/persistence.md).
