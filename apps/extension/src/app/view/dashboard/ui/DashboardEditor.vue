<script setup lang="ts">
import {
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_MARKER_LABELS,
} from '../../../domain/settings/settings';
const markers = Object.keys(SMART_TASK_MARKER_FIELDS).map((id) => ({
  id,
  label: SMART_TASK_MARKER_LABELS[id as keyof typeof SMART_TASK_MARKER_LABELS],
}));
</script>
<template>
  <form id="profile-form">
    <h2>Настройки чата</h2>
    <div class="field">
      <label for="chat-name">Название задачи</label>
      <input id="chat-name" maxlength="100" />
    </div>
    <label class="check"><input id="inherit" type="checkbox" />Использовать общие настройки</label>
    <fieldset id="profile-fields">
      <div class="field">
        <label for="preset">Профиль автоматизации</label>
        <select id="preset"></select>
        <button id="delete-preset" class="button button-quiet" type="button" disabled>
          Удалить выбранный профиль
        </button>
      </div>
      <div class="field">
        <label for="chat-mode">Режим автоматизации</label>
        <select id="chat-mode">
          <option value="classic">Классический</option>
          <option value="smart">Автономный · Smart Task</option>
        </select>
      </div>
      <div class="field">
        <label for="chat-message">Сообщение продолжения</label>
        <input id="chat-message" maxlength="2000" required />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="chat-delay">Задержка, сек.</label>
          <input id="chat-delay" type="number" min="0" max="3600" step="0.1" required />
        </div>
        <div class="field">
          <label for="chat-limit">Лимит отправок</label>
          <input id="chat-limit" type="number" min="1" max="10000" required />
        </div>
      </div>
      <div class="field">
        <label for="chat-time-limit">Лимит времени, мин. (0 — без ограничения)</label>
        <input id="chat-time-limit" type="number" min="0" max="10080" required />
      </div>
      <div id="chat-smart-fields" hidden>
        <h3 class="profile-group-title">Smart Task</h3>
        <div class="field">
          <label for="chat-guidance">Дополнительные инструкции</label>
          <textarea id="chat-guidance" rows="4" maxlength="4000"></textarea>
          <p class="field-help">Добавляются к стартовому шаблону.</p>
        </div>
        <details>
          <summary>Маркеры Smart Task</summary>
          <label v-for="marker in markers" :key="marker.id" class="check">
            <input :id="'enabled-' + marker.id" type="checkbox" />{{ marker.label }} активен
          </label>
          <p class="field-help">
            Отключение текстового маркера не отменяет обязательное разрешение, необходимость данных
            или ограничения сервиса. Отключённый защитный маркер при появлении вызовет паузу.
          </p>
          <div class="field">
            <label for="smartContinueMarker">Продолжение</label>
            <input id="smartContinueMarker" maxlength="64" required />
          </div>
          <div class="field">
            <label for="smartCompletedMarker">Завершение</label>
            <input id="smartCompletedMarker" maxlength="64" required />
          </div>
          <div class="field">
            <label for="smartWaitingMarker">Ожидание</label>
            <input id="smartWaitingMarker" maxlength="64" required />
          </div>
          <div class="field">
            <label for="smartConfirmationMarker">Подтверждение</label>
            <input id="smartConfirmationMarker" maxlength="64" required />
          </div>
          <div class="field">
            <label for="smartInputMarker">Необходима информация</label>
            <input id="smartInputMarker" maxlength="64" required />
          </div>
          <div class="field">
            <label for="smartErrorMarker">Ошибка</label>
            <input id="smartErrorMarker" maxlength="64" required />
          </div>
          <div class="field">
            <label for="smartBlockedMarker">Блокировка</label>
            <input id="smartBlockedMarker" maxlength="64" required />
          </div>
          <div class="field">
            <label for="smartConfirmationReaction">Запрос подтверждения</label>
            <select id="smartConfirmationReaction">
              <option value="pause">Пауза</option>
              <option value="other_work">Продолжить другую работу</option>
            </select>
          </div>
          <div class="field">
            <label for="smartInputReaction">Запрос данных</label>
            <select id="smartInputReaction">
              <option value="pause">Пауза</option>
              <option value="other_work">Продолжить другую работу</option>
            </select>
          </div>
        </details>
        <details>
          <summary>Промпты и стратегия</summary>
          <div class="field">
            <label for="smartStrategy">Стратегия</label>
            <select id="smartStrategy">
              <option value="minimal">Минимальная</option>
              <option value="contextual">Контекстная</option>
            </select>
          </div>
          <div class="field">
            <label for="smartMissingStatus">Ответ без маркера</label>
            <select id="smartMissingStatus">
              <option value="auto">По стратегии</option>
              <option value="continue">Продолжить</option>
              <option value="clarify">Уточнить статус</option>
              <option value="pause">Пауза</option>
            </select>
          </div>
          <label class="check">
            <input id="smartStartEnabled" type="checkbox" />
            Отправлять стартовые инструкции
          </label>
          <p class="field-help">
            Минимальная стратегия использует обычное сообщение продолжения. Без стартовых инструкций
            предполагается, что задача и маркеры уже согласованы в чате.
          </p>
          <div class="field">
            <label for="smartStartTemplate">Стартовый промпт</label>
            <textarea id="smartStartTemplate" rows="8" maxlength="8000" required></textarea>
          </div>
          <div class="field">
            <label for="smartContinuePrompt">Контекстное продолжение</label>
            <textarea id="smartContinuePrompt" rows="2" maxlength="2000" required></textarea>
          </div>
          <div class="field">
            <label for="smartWaitPrompt">Проверка события</label>
            <textarea id="smartWaitPrompt" rows="2" maxlength="2000" required></textarea>
          </div>
          <div class="field">
            <label for="smartErrorPrompt">Восстановление</label>
            <textarea id="smartErrorPrompt" rows="2" maxlength="2000" required></textarea>
          </div>
          <div class="field">
            <label for="smartClarifyPrompt">Уточнение статуса</label>
            <textarea id="smartClarifyPrompt" rows="2" maxlength="2000" required></textarea>
          </div>
          <!-- prettier-ignore -->
          <p v-pre class="field-help">
            Переменные: {{statusRule}}, {{continue}}, {{completed}}, {{waiting}},
            {{confirmation}}, {{input}}, {{error}}, {{blocked}}. Обязательны statusRule и
            переменные активных маркеров.
          </p>
          <div class="field">
            <label for="smart-start-preview">Предпросмотр стартового сообщения</label>
            <textarea id="smart-start-preview" rows="5" readonly></textarea>
          </div>
          <button id="reset-smart-prompts" class="button button-secondary" type="button">
            Сбросить промпты и стратегию
          </button>
        </details>
        <div class="field-row">
          <div class="field">
            <label for="chat-wait-initial">Первый интервал, сек.</label>
            <input id="chat-wait-initial" type="number" min="5" max="600" required />
          </div>
          <div class="field">
            <label for="chat-wait-max">Макс. интервал, сек.</label>
            <input id="chat-wait-max" type="number" min="5" max="600" required />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="chat-wait-checks">Проверок события</label>
            <input id="chat-wait-checks" type="number" min="1" max="20" required />
          </div>
          <div class="field">
            <label for="chat-wait-minutes">Ожидание, мин.</label>
            <input id="chat-wait-minutes" type="number" min="1" max="60" required />
          </div>
        </div>
        <details>
          <summary>Техническое восстановление</summary>
          <label class="check">
            <input id="smartRecoveryEnabled" type="checkbox" />
            Автоматически восстанавливаться
          </label>
          <div class="field-row">
            <div class="field">
              <label for="smartRecoveryChecks">Проверок за запуск</label>
              <input id="smartRecoveryChecks" type="number" min="1" max="10" required />
            </div>
            <div class="field">
              <label for="smartRecoveryDelay">Первый интервал, сек.</label>
              <input id="smartRecoveryDelay" type="number" min="5" max="600" required />
            </div>
          </div>
          <label class="check">
            <input id="smartRecoveryBackoff" type="checkbox" />
            Удваивать интервал
          </label>
        </details>
        <div class="field-row">
          <div class="field">
            <label for="chat-error-retries">Попыток исправления ошибки модели</label>
            <input id="chat-error-retries" type="number" min="0" max="5" required />
          </div>
          <div class="field">
            <label for="chat-clarifications">Уточнений статуса</label>
            <input id="chat-clarifications" type="number" min="0" max="3" required />
          </div>
        </div>
      </div>
      <div id="chat-classic-fields">
        <h3 class="profile-group-title">Завершение Classic</h3>
        <div class="field">
          <label for="chat-stop">Стоп-слово</label>
          <input id="chat-stop" maxlength="200" required />
        </div>
        <div class="field">
          <label for="chat-match">Условие совпадения</label>
          <select id="chat-match">
            <option value="contains">Содержит</option>
            <option value="equals">Совпадает</option>
          </select>
        </div>
        <label class="check"><input id="chat-case" type="checkbox" />Учитывать регистр</label>
      </div>
      <h3 class="profile-group-title">Сохранённые профили</h3>
      <div class="field">
        <label for="preset-name">Название нового профиля</label>
        <input id="preset-name" maxlength="80" />
      </div>
      <div class="manager-actions">
        <button id="save-preset" class="button button-secondary" type="button">
          Сохранить профиль
        </button>
      </div>
    </fieldset>
    <div class="profile-footer">
      <p id="profile-error" role="alert"></p>
      <div class="manager-actions">
        <button class="button button-primary" type="submit">Сохранить чат</button>
        <button id="forget-profile" class="button button-quiet" type="button">Сбросить</button>
        <button id="close-profile" class="button button-secondary" type="button">Отмена</button>
      </div>
    </div>
  </form>
</template>
