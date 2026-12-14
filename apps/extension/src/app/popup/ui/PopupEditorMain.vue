<template>
  <div class="field">
    <label for="quick-mode">Режим</label>
    <select id="quick-mode">
      <option value="classic">Классический</option>
      <option value="smart">Smart Task</option>
    </select>
  </div>
  <h3>Продолжение</h3>
  <div id="quick-strategy-fields" class="quick-stack" hidden>
    <div class="field">
      <label for="quick-strategy">Стратегия</label>
      <select id="quick-strategy">
        <option value="minimal">Минимальная · короткое сообщение</option>
        <option value="contextual">Контекстная · шаблон продолжения</option>
      </select>
    </div>
    <div class="field">
      <label for="quick-missing">Ответ без активного маркера</label>
      <select id="quick-missing">
        <option value="auto">По стратегии</option>
        <option value="continue">Продолжить</option>
        <option value="clarify">Уточнить статус</option>
        <option value="pause">Приостановить</option>
      </select>
      <p id="quick-policy-help" class="field-help"></p>
    </div>
  </div>
  <div class="field">
    <label for="quick-message">Короткое сообщение</label>
    <textarea id="quick-message" rows="2" maxlength="2000" required></textarea>
  </div>
  <div class="field" id="quick-classic-stop">
    <label id="quick-stop-label" for="quick-stop">Стоп-слово</label>
    <input id="quick-stop" maxlength="200" required />
  </div>
</template>
