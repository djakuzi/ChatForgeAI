<template>
  <div class="field">
    <label for="quick-prompt-select">Шаблон</label>
    <select id="quick-prompt-select">
      <option value="smartStartTemplate">Стартовые инструкции</option>
      <option value="smartContinuePrompt">Контекстное продолжение</option>
      <option value="smartWaitPrompt">Проверка события</option>
      <option value="smartErrorPrompt">Восстановление после ошибки</option>
      <option value="smartClarifyPrompt">Уточнение статуса</option>
    </select>
  </div>
  <div class="field">
    <label for="quick-prompt-text">Текст шаблона</label>
    <textarea id="quick-prompt-text" rows="6" required></textarea>
    <p id="quick-prompt-count" class="field-help"></p>
  </div>
  <div class="field">
    <label for="quick-variable">Вставить переменную</label>
    <select id="quick-variable">
      <option value="">Выберите переменную</option>
      <option value="statusRule">Правило статусов</option>
      <option value="continue">Продолжение</option>
      <option value="completed">Завершение</option>
      <option value="waiting">Ожидание</option>
      <option value="confirmation">Подтверждение</option>
      <option value="input">Нужны данные</option>
      <option value="error">Ошибка</option>
      <option value="blocked">Блокировка</option>
    </select>
    <p class="field-help">Строки с переменными отключённых маркеров исключаются.</p>
  </div>
  <button id="quick-prompt-reset" class="button button-secondary" type="button">
    Восстановить стандартный шаблон
  </button>
  <div class="field" id="quick-guidance-field">
    <label for="quick-guidance">Дополнительные инструкции</label>
    <textarea id="quick-guidance" rows="3" maxlength="4000"></textarea>
  </div>
  <div class="quick-stack">
    <h3>Предпросмотр отправки</h3>
    <p id="quick-preview" class="quick-preview"></p>
  </div>
</template>
