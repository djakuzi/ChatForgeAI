<template>
  <div class="field">
    <label for="automationMode">Режим по умолчанию</label>
    <select id="automationMode" name="automationMode">
      <option value="classic">Классический</option>
      <option value="smart">Автономный · Smart Task</option>
    </select>
    <p class="field-help">
      В автономном режиме стартовые инструкции отправляются после готового ответа.
    </p>
  </div>
  <div class="field">
    <label for="message">Сообщение</label
    ><input
      id="message"
      name="message"
      required
      maxlength="2000"
      aria-describedby="message-help message-error"
    />
    <p class="field-help" id="message-help">
      Текст для Classic и минимальной стратегии Smart Task.
    </p>
    <p class="field-error" id="message-error"></p>
  </div>
  <div class="field">
    <label for="delay">Задержка, сек.</label
    ><input
      id="delay"
      name="delay"
      type="number"
      min="0"
      max="3600"
      step="0.1"
      required
      aria-describedby="delay-help delay-error"
    />
    <p class="field-help" id="delay-help">После завершения ответа.</p>
    <p class="field-error" id="delay-error"></p>
  </div>
</template>
