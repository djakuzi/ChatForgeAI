<template>
  <h3>Ограничения запуска</h3>
  <div class="quick-grid">
    <div class="field">
      <label for="quick-delay">Задержка, сек.</label>
      <input id="quick-delay" type="number" min="0" max="3600" step="0.001" required />
    </div>
    <div class="field">
      <label for="quick-limit">Лимит отправок</label>
      <input id="quick-limit" type="number" min="1" max="10000" required />
    </div>
    <div class="field">
      <label for="quick-time">Время, мин.</label>
      <input id="quick-time" type="number" min="0" max="10080" required />
      <p class="field-help">0 — без ограничения</p>
    </div>
  </div>
  <h3>Восстановление контекста</h3>
  <label class="review-check">
    <input id="quick-clear-draft" type="checkbox" />
    Автоматически очищать черновик
  </label>
  <label class="review-check">
    <input id="quick-context-recovery" type="checkbox" />
    Восстанавливать контекст чата
  </label>
  <div class="field">
    <label for="quick-context-checks">Лимит попыток восстановления</label>
    <input id="quick-context-checks" type="number" min="1" max="10" required />
    <p class="field-help">После подтверждённой отправки счётчик сбрасывается.</p>
  </div>
  <label class="review-check">
    <input id="quick-automation-recovery" type="checkbox" />
    Восстанавливать автоматизацию
  </label>
  <div class="field">
    <label for="quick-automation-checks">Лимит попыток восстановления автоматизации</label>
    <input id="quick-automation-checks" type="number" min="1" max="10" required />
    <p class="field-help">После подтверждённой отправки счётчик сбрасывается.</p>
  </div>
</template>
