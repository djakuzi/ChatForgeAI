<template>
  <div class="field">
    <label for="quick-preset">Сохранённые профили</label>
    <select id="quick-preset"></select>
  </div>
  <button id="quick-preset-load" class="button button-secondary" type="button">
    Загрузить в редактор
  </button>
  <p class="field-help">Загрузка заменяет черновик. Для запуска нажмите «Применить».</p>
  <details id="quick-preset-manage">
    <summary>
      Управление выбранным профилем
      <span class="ui-icon icon-chevron chevron" aria-hidden="true"></span>
    </summary>
    <div class="quick-stack">
      <div class="field">
        <label for="quick-rename">Новое название</label>
        <input id="quick-rename" maxlength="80" />
      </div>
      <div class="quick-actions">
        <button id="quick-preset-rename" class="button button-secondary" type="button">
          Переименовать
        </button>
        <button id="quick-preset-delete" class="button button-quiet" type="button">
          Удалить
        </button>
      </div>
    </div>
  </details>
  <div class="quick-stack quick-profile-create">
    <h3>Новый профиль</h3>
    <div class="field">
      <label for="quick-preset-name">Название</label>
      <input id="quick-preset-name" maxlength="80" />
    </div>
    <button id="quick-preset-save" class="button button-secondary" type="button">
      Сохранить параметры как профиль
    </button>
  </div>
  <p id="quick-profile-notice" class="field-help" role="status"></p>
</template>
