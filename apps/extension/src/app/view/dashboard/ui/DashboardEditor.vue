<script setup lang="ts">
import {
  SMART_TASK_MARKER_FIELDS,
  SMART_TASK_MARKER_LABELS,
} from '../../../domain/settings/settings';
const markers = Object.keys(SMART_TASK_MARKER_FIELDS).map((id) => ({
  id,
  field: SMART_TASK_MARKER_FIELDS[id as keyof typeof SMART_TASK_MARKER_FIELDS],
  label: SMART_TASK_MARKER_LABELS[id as keyof typeof SMART_TASK_MARKER_LABELS],
}));
</script>
<template>
  <form id="profile-form">
    <header class="profile-header">
      <h2 id="profile-title">Настройки чата</h2>
      <div class="profile-context">
        <div class="profile-context-fields">
          <div class="field">
            <label for="chat-name">Название задачи</label>
            <input id="chat-name" maxlength="100" />
          </div>
          <div class="field">
            <label for="chat-mode">Режим автоматизации</label>
            <select id="chat-mode" aria-describedby="profile-inherit-hint">
              <option value="classic">Классический</option>
              <option value="smart">Автономный · Smart Task</option>
            </select>
          </div>
        </div>
        <div class="profile-source">
          <label class="check">
            <input id="inherit" type="checkbox" aria-describedby="profile-inherit-hint" />
            Использовать общие настройки
          </label>
          <p id="profile-inherit-hint" class="field-help" hidden>
            Индивидуальные параметры заблокированы. При сохранении будут использованы общие
            настройки.
          </p>
        </div>
      </div>
      <nav class="profile-nav" aria-label="Разделы настроек чата">
        <button type="button" data-profile-tab="main" aria-pressed="true">Основное</button>
        <button type="button" data-profile-tab="markers" data-smart-tab hidden aria-pressed="false">
          Маркеры
        </button>
        <button type="button" data-profile-tab="prompts" data-smart-tab hidden aria-pressed="false">
          Промпты
        </button>
        <button type="button" data-profile-tab="limits" aria-pressed="false">Лимиты</button>
        <button
          type="button"
          data-profile-tab="recovery"
          data-smart-tab
          hidden
          aria-pressed="false"
        >
          Восстановление
        </button>
        <button type="button" data-profile-tab="profiles" aria-pressed="false">Профили</button>
      </nav>
    </header>
    <div class="profile-scroll" tabindex="0" aria-label="Параметры выбранного раздела">
      <fieldset id="profile-fields">
        <section class="profile-section" data-profile-panel="main">
          <div class="field">
            <label for="chat-message">Сообщение продолжения</label>
            <input id="chat-message" maxlength="2000" required />
          </div>
        </section>
        <section class="profile-section" data-profile-panel="limits" hidden>
          <h3>Ограничения запуска</h3>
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
            <label for="chat-time-limit">Максимальное время работы, мин.</label>
            <input
              id="chat-time-limit"
              type="number"
              min="0"
              max="10080"
              aria-describedby="chat-time-limit-help"
              required
            />
            <p id="chat-time-limit-help" class="field-help">0 — без ограничения по времени.</p>
          </div>
          <h3 class="profile-group-title">Восстановление контекста</h3>
          <label class="check">
            <input id="chat-clear-draft" type="checkbox" />
            Автоматически очищать черновик
          </label>
          <label class="check">
            <input id="chat-context-recovery" type="checkbox" />
            Восстанавливать контекст чата
          </label>
          <div class="field">
            <label for="chat-context-checks">Лимит попыток восстановления</label>
            <input id="chat-context-checks" type="number" min="1" max="10" required />
            <p class="field-help">После подтверждённой отправки счётчик сбрасывается.</p>
          </div>
          <label class="check">
            <input id="chat-automation-recovery" type="checkbox" />
            Восстанавливать автоматизацию
          </label>
          <div class="field">
            <label for="chat-automation-checks">Лимит попыток восстановления автоматизации</label>
            <input id="chat-automation-checks" type="number" min="1" max="10" required />
            <p class="field-help">После подтверждённой отправки счётчик сбрасывается.</p>
          </div>
        </section>
        <div id="chat-smart-fields" hidden>
          <section class="profile-section" data-profile-panel="main">
            <div class="field">
              <label for="chat-guidance">Дополнительные инструкции</label>
              <textarea id="chat-guidance" rows="4" maxlength="4000"></textarea>
              <p class="field-help">Добавляются к стартовому шаблону.</p>
            </div>
          </section>
          <section class="profile-section" data-profile-panel="markers" hidden>
            <h3>Маркеры Smart Task</h3>
            <div class="profile-markers">
              <div v-for="marker in markers" :key="marker.id" class="profile-marker">
                <label class="check">
                  <input :id="'enabled-' + marker.id" type="checkbox" />{{ marker.label }}
                </label>
                <div class="field">
                  <input
                    :id="marker.field"
                    :aria-label="marker.label + ': маркер'"
                    maxlength="64"
                    required
                  />
                </div>
              </div>
            </div>
            <p class="field-help">
              Отключение текстового маркера не отменяет обязательное разрешение, необходимость
              данных или ограничения сервиса. Отключённый защитный маркер при появлении вызовет
              паузу.
            </p>
            <h3 class="profile-group-title">Реакции</h3>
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
          </section>
          <section class="profile-section" data-profile-panel="prompts" hidden>
            <h3>Стратегия и шаблоны</h3>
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
              Минимальная стратегия использует обычное сообщение продолжения. Без стартовых
              инструкций предполагается, что задача и маркеры уже согласованы в чате.
            </p>
            <div class="field">
              <label for="profile-prompt-select">Редактируемый шаблон</label>
              <select id="profile-prompt-select">
                <option value="smartStartTemplate">Стартовый промпт</option>
                <option value="smartContinuePrompt">Контекстное продолжение</option>
                <option value="smartWaitPrompt">Проверка события</option>
                <option value="smartErrorPrompt">Восстановление</option>
                <option value="smartClarifyPrompt">Уточнение статуса</option>
              </select>
            </div>
            <div class="field" data-profile-prompt="smartStartTemplate">
              <label for="smartStartTemplate">Стартовый промпт</label>
              <textarea id="smartStartTemplate" rows="8" maxlength="8000" required></textarea>
            </div>
            <div class="field" data-profile-prompt="smartContinuePrompt" hidden>
              <label for="smartContinuePrompt">Контекстное продолжение</label>
              <textarea id="smartContinuePrompt" rows="2" maxlength="2000" required></textarea>
            </div>
            <div class="field" data-profile-prompt="smartWaitPrompt" hidden>
              <label for="smartWaitPrompt">Проверка события</label>
              <textarea id="smartWaitPrompt" rows="2" maxlength="2000" required></textarea>
            </div>
            <div class="field" data-profile-prompt="smartErrorPrompt" hidden>
              <label for="smartErrorPrompt">Восстановление</label>
              <textarea id="smartErrorPrompt" rows="2" maxlength="2000" required></textarea>
            </div>
            <div class="field" data-profile-prompt="smartClarifyPrompt" hidden>
              <label for="smartClarifyPrompt">Уточнение статуса</label>
              <textarea id="smartClarifyPrompt" rows="2" maxlength="2000" required></textarea>
            </div>
            <!-- prettier-ignore -->
            <p v-pre class="field-help">
              Переменные: {{statusRule}}, {{continue}}, {{completed}}, {{waiting}},
              {{confirmation}}, {{input}}, {{error}}, {{blocked}}. Обязательны statusRule и
              переменные активных маркеров.
            </p>
            <details id="profile-preview">
              <summary>
                Предпросмотр стартового сообщения
                <span class="ui-icon icon-chevron chevron" aria-hidden="true"></span>
              </summary>
              <div class="field">
                <label for="smart-start-preview">Предпросмотр стартового сообщения</label>
                <textarea id="smart-start-preview" rows="5" readonly></textarea>
              </div>
            </details>
            <button id="reset-smart-prompts" class="button button-secondary" type="button">
              Сбросить промпты и стратегию
            </button>
          </section>
          <section class="profile-section" data-profile-panel="limits" hidden>
            <h3 class="profile-group-title">Ожидание события</h3>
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
          </section>
          <section class="profile-section" data-profile-panel="recovery" hidden>
            <h3>Техническое восстановление</h3>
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
            <h3 class="profile-group-title">Ошибки модели и статусы</h3>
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
          </section>
        </div>
        <section class="profile-section" data-profile-panel="main">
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
        </section>
        <section class="profile-section" data-profile-panel="profiles" hidden>
          <h3>Профили автоматизации</h3>
          <div class="field">
            <label for="preset">Профиль автоматизации</label>
            <select id="preset"></select>
            <button id="delete-preset" class="button button-quiet" type="button" disabled>
              Удалить выбранный профиль
            </button>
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
        </section>
      </fieldset>
    </div>
    <div class="profile-footer">
      <p id="profile-error" role="alert"></p>
      <div class="manager-actions">
        <button id="forget-profile" class="button button-quiet" type="button">Сбросить</button>
        <button id="close-profile" class="button button-secondary" type="button">Отмена</button>
        <button class="button button-primary" type="submit">Сохранить чат</button>
      </div>
    </div>
  </form>
</template>
