<template>
  <div class="field">
    <label for="stopWord">Стоп-слово</label
    ><input
      id="stopWord"
      name="stopWord"
      required
      maxlength="200"
      aria-describedby="stop-help stopWord-error"
    />
    <p class="field-help" id="stop-help">Ищем в последней непустой строке ответа.</p>
    <p class="field-error" id="stopWord-error"></p>
  </div>
  <div class="field">
    <label for="matchMode">Условие совпадения</label
    ><select id="matchMode" name="matchMode">
      <option value="contains">Строка содержит стоп-слово</option>
      <option value="equals">Строка полностью совпадает</option>
    </select>
  </div>
  <label class="check"
    ><input name="caseSensitive" type="checkbox" /><span
      ><strong>Учитывать регистр</strong
      ><small>Например, TASK и task считаются разными.</small></span
    ></label
  >
</template>
