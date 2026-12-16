<template>
  <p id="quick-marker-warning" class="field-help" role="status"></p>
  <div class="quick-actions">
    <button id="quick-markers-all" class="button button-secondary" type="button">
      Включить все
    </button>
    <button id="quick-markers-none" class="button button-quiet" type="button">Отключить все</button>
  </div>
  <div id="quick-marker-list"></div>
  <p class="field-help">
    Отключённые обычные статусы обрабатываются как ответ без метки. Запрос разрешения, данных и
    блокировка сохраняют защитную паузу.
  </p>
  <div class="field">
    <label for="quick-confirmation-reaction">Запрос подтверждения</label>
    <select id="quick-confirmation-reaction">
      <option value="pause">Пауза</option>
      <option value="other_work">Продолжить другую работу</option>
    </select>
  </div>
  <div class="field">
    <label for="quick-input-reaction">Запрос данных</label>
    <select id="quick-input-reaction">
      <option value="pause">Пауза</option>
      <option value="other_work">Продолжить другую работу</option>
    </select>
  </div>
  <p class="field-help">
    Другая работа не разрешает ожидающее действие и не обходит ограничения сервиса.
  </p>
</template>
