<template>
  <h2 id="scheduler-title">Очередь и нагрузка</h2>
  <p>Пауза занимает слот. Очередь ждёт освобождения места.</p>
  <form id="scheduler">
    <div class="field">
      <label for="parallel-limit">Активных чатов (1–20)</label>
      <input id="parallel-limit" type="number" min="1" max="20" required />
    </div>
    <div class="field">
      <label for="start-delay">Интервал запуска, сек.</label>
      <input id="start-delay" type="number" min="0" max="60" step="0.1" required />
    </div>
    <button class="button button-primary" type="submit">Сохранить</button>
  </form>
</template>
