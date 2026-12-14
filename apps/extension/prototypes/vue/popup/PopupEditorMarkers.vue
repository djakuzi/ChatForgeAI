<template>
  <p id="quick-marker-warning" class="field-help" role="status"></p>
  <div class="quick-actions">
    <button id="quick-markers-all" class="button button-secondary" type="button">
      Включить все
    </button>
    <button id="quick-markers-none" class="button button-quiet" type="button">
      Отключить все
    </button>
  </div>
  <div id="quick-marker-list"></div>
  <p class="field-help">
    Отключённые обычные статусы обрабатываются как ответ без метки.
  </p>
</template>
