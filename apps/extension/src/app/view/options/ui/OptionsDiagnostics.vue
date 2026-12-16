<template>
  <label class="check"
    ><input name="debug" type="checkbox" /><span
      ><strong>Подробный журнал</strong
      ><small>Больше событий без сохранения текста диалога.</small></span
    ></label
  >
  <div class="field-row">
    <div class="field">
      <label for="uiTimeout">Тайм-аут, сек.</label
      ><input
        id="uiTimeout"
        name="uiTimeout"
        type="number"
        min="3"
        max="120"
        step="1"
        required
        aria-describedby="timeout-help uiTimeout-error"
      />
      <p class="field-help" id="timeout-help">Ожидание элементов чата.</p>
      <p class="field-error" id="uiTimeout-error"></p>
    </div>
    <div class="field">
      <label for="logLimit">Записей в журнале</label
      ><input
        id="logLimit"
        name="logLimit"
        type="number"
        min="20"
        max="1000"
        required
        aria-describedby="log-help logLimit-error"
      />
      <p class="field-help" id="log-help">Максимум в текущей вкладке.</p>
      <p class="field-error" id="logLimit-error"></p>
    </div>
  </div>
</template>
