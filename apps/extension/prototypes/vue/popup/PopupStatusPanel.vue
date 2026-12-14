<script setup lang="ts">
import { usePopupStatusStore } from './status-store';

const store = usePopupStatusStore();
</script>

<template>
  <div class="context-row">
    <span class="context-label" id="route">{{ store.state.route ?? 'Текущий чат' }}</span>
    <span class="context-count" id="count">{{ store.state.count ?? '' }}</span>
  </div>
  <div class="status-row">
    <span
      id="status-icon"
      class="status-icon"
      aria-hidden="true"
      :data-tone="store.state.tone"
    ></span>
    <h2 id="phase" class="status-heading" role="status">
      {{ store.state.heading ?? 'Подключение…' }}
    </h2>
  </div>
  <p id="reason" class="status-copy">
    {{
      store.state.description === undefined ? 'Проверка текущей вкладки.' : store.state.description
    }}
  </p>
  <p id="run-time" class="status-copy" :hidden="store.state.timeHidden ?? true">
    {{ store.state.time ?? '' }}
  </p>
  <progress
    class="run-progress"
    id="progress"
    :max="store.state.progressMax ?? 20"
    :value="store.state.progressValue ?? 0"
    aria-label="Использованный лимит отправок"
    :hidden="store.state.progressHidden ?? true"
  ></progress>
  <div class="field popup-mode" id="run-mode-field">
    <label for="run-mode" id="run-mode-label">{{
      store.state.runModeLabel ?? 'Режим запуска'
    }}</label>
    <select
      id="run-mode"
      :value="store.state.runMode ?? 'classic'"
      :disabled="store.state.runModeDisabled ?? true"
    >
      <option value="classic">Классический</option>
      <option value="smart">Автономный · Smart Task</option>
    </select>
  </div>
  <div class="run-actions">
    <button
      class="button button-primary"
      id="start"
      type="button"
      :hidden="store.state.startHidden ?? false"
      :disabled="store.state.startDisabled ?? true"
    >
      Запустить
    </button>
    <button
      class="button button-secondary"
      id="restore"
      type="button"
      :hidden="store.state.restoreHidden ?? true"
      :disabled="store.state.restoreDisabled ?? false"
    >
      Восстановить
    </button>
    <button
      class="button button-primary"
      id="pause"
      type="button"
      :hidden="store.state.pauseHidden ?? true"
      :disabled="store.state.pauseDisabled ?? false"
    >
      {{ store.state.pauseLabel ?? 'Пауза' }}
    </button>
    <button
      class="button button-secondary"
      id="stop"
      type="button"
      :hidden="store.state.stopHidden ?? true"
      :disabled="store.state.stopDisabled ?? false"
    >
      Остановить
    </button>
  </div>
  <p id="confidence" class="status-note">{{ store.state.confidence ?? '' }}</p>
  <div id="review-attempt" class="attempt-review" :hidden="store.state.reviewHidden ?? true">
    <p>Проверьте последнее сообщение в чате. Проверка не отправляет сообщение повторно.</p>
    <label class="review-check">
      <input id="review-ack" type="checkbox" />
      <span>Я проверил предыдущую отправку</span>
    </label>
    <button id="review-confirm" class="button button-secondary" type="button" disabled>
      Отметить проверенной
    </button>
    <p id="review-result" role="status" class="status-note"></p>
  </div>
</template>
