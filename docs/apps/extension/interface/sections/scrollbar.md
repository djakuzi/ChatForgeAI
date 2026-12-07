# Прокрутка

Popup не прокручивает body. Flex-layout ограничен 600 px и высотой viewport, header, run-panel и footer не сжимаются. Единственная область popup-scroll имеет min-height: 0 и overflow-y: auto. Журнал не получает вложенный scrollbar. Нативный Chrome scrollbar оформлен шириной 7 px, прозрачным треком и скруглённым thumb; нет платформенных стрелок. Не скрывать скролл полностью, не перехватывать wheel и не реализовывать JS-scrollbar. Область имеет доступное имя и tabindex. При forced colors используется системный контраст.

Проверка: закрытый ready без переполнения, обе секции раскрыты, 150 событий, высота 600 и ограниченная высота; кнопки запуска и остановки не меняют положение. На реальных macOS/Linux проверить системный режим полос прокрутки отдельно. [MDN scrollbars](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scrollbars_styling).
