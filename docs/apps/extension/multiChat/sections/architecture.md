# Архитектура

Manager координирует независимые контроллеры чатов; не владеет их DOM и не отправляет сообщения в ChatGPT.

## Владельцы состояния

| Компонент | Ответственность |
| --- | --- |
| Automation runtime | DOM, отправка, остановка, таймер, локальный журнал |
| Lease API | Атомарный глобальный предел и уникальность chat ID |
| Sessions runtime | Реестр снимков, команды, очередь и жизненный цикл |
| Profiles | Настройки чата, наследование, пресеты |
| Repository | Сессионный снимок, постоянные коллекции |
| Dashboard / Popup | Представления и явные действия пользователя |

Manager и Lease API используют [независимые очереди сериализации](../rules/concurrencyRule.md). Контроллеры не передают друг другу DOM, ответы или журналы.

## Протокол

| Тип | Направление и назначение |
| --- | --- |
| MANAGER | UI → Manager: LIST, CONFIG, PROFILE, PRESET, FORGET, START, PAUSE, RESUME, STOP, STOP_ALL, LOG, CLEAR_HISTORY |
| SESSION_REPORT | Controller → Manager: компактный снимок |
| SESSION_STATUS | Manager → Controller: состояние без диагностики DOM и журнала |
| START | Manager → Controller: settings, expectedRoute |
| STATUS | Подробности выбранного контроллера, включая журнал |

MANAGER принимается от страниц расширения; SESSION_REPORT — от активного верхнего frame вкладки. Допуск привязан к актуальной ревизии согласия. Снимок содержит mode, phase, reason, route, iterations, maxIterations, attemptUncertain и другие ограниченные поля. instanceId и reportSequence защищают от старых отчётов; revision сессионного снимка — от применения устаревших ответов в UI.

## Проверка маршрута

Вкладка определяется tabId, диалог — каноническим chat ID независимо от проектного или обычного URL. Manager проверяет маршрут до и после подключения скрипта; Controller сверяет expectedRoute и повторно проверяет DOM после lease. Первое сообщение нового чата отправляет пользователь. Неоднозначный START не переигрывается.

[Очередь и расписание](./scheduler.md) · [Хранение](./storage.md).
