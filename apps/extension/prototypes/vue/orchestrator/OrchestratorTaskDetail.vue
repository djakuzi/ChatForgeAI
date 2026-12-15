<script setup lang="ts">
import { shallowRef } from 'vue';
import type { TaskHeader } from '../../../src/app/orchestrator/task-view';

const header = shallowRef<TaskHeader>();

function render(next: TaskHeader) {
  header.value = next;
}

defineExpose({ render });
</script>

<template>
  <h2 id="task-heading">{{ header?.heading ?? 'Задача' }}</h2>
  <p id="task-state" role="status">{{ header?.status }}</p>
  <p id="task-reason">{{ header?.reason }}</p>
  <p id="task-metrics">{{ header?.metrics }}</p>
  <p id="task-revision" class="orchestrator-revision">{{ header?.revision }}</p>
  <p id="task-release-plan" :hidden="header?.releasePlanHidden ?? true">{{ header?.releasePlan }}</p>
  <details class="orchestrator-original icon-chevron">
    <summary>Исходная задача</summary>
    <pre id="original-task">{{ header?.prompt }}</pre>
  </details>
  <div id="task-workflow" class="orchestrator-workflow">
    <span
      v-for="(agent, index) in header?.workflow ?? []"
      :key="index"
      :data-active="agent.active ? 'true' : undefined"
      >{{ agent.name }}</span
    >
  </div>
  <div id="preflight-panel" hidden>
    <p>Перед продолжением релиза требуется проверить CI одобренной ревизии.</p>
    <button id="check-preflight" class="button button-primary" type="button">
      Проверить CI
    </button>
  </div>
  <div id="auto-panel" hidden>
    <p id="auto-hint" role="status"></p>
    <div class="manager-actions">
      <button id="auto-run" class="button button-primary" type="button">
        Запустить автоматически
      </button>
      <button id="auto-stop" class="button button-secondary" type="button" hidden>
        Остановить передачу
      </button>
      <button id="auto-recover" class="button button-secondary" type="button" hidden>
        Проверить и продолжить вручную
      </button>
    </div>
  </div>
  <form id="handoff-form" hidden>
    <div class="field">
      <label for="prepared-prompt">Инструкции текущего агента</label>
      <textarea id="prepared-prompt" rows="8" readonly></textarea>
    </div>
    <div class="manager-actions">
      <button id="copy-prompt" class="button button-secondary" type="button">
        Копировать промпт
      </button>
      <button id="open-chat" class="button button-secondary" type="button">
        Открыть чат
      </button>
      <button id="prepare-draft" class="button button-secondary" type="button">
        Подготовить черновик
      </button>
    </div>
    <div class="field">
      <label for="handoff-result">Результат агента (JSON)</label>
      <textarea
        id="handoff-result"
        rows="6"
        maxlength="200000"
        aria-describedby="handoff-result-help"
        required
      ></textarea>
      <p class="field-help" id="handoff-result-help">
        До 32 000 символов в output и до 200 000 символов во всём JSON.
      </p>
    </div>
    <button class="button button-primary" type="submit">Принять результат</button>
  </form>
  <form id="rotation-form" hidden>
    <p>Создайте новый чат в исходном проекте, затем назначьте его текущей роли.</p>
    <div class="manager-actions">
      <button id="open-rotation-project" class="button button-secondary" type="button">
        Открыть проект
      </button>
      <button id="find-rotation-chats" class="button button-secondary" type="button">
        Найти открытые чаты
      </button>
    </div>
    <p id="rotation-hint" role="status"></p>
    <datalist id="rotation-chats"></datalist>
    <div class="field">
      <label for="replacement-chat">URL нового чата в том же проекте</label>
      <input id="replacement-chat" type="url" list="rotation-chats" required />
    </div>
    <label class="check">
      <input id="rotation-membership" type="checkbox" required />
      Новый чат находится в исходном проекте.
    </label>
    <button class="button button-primary" type="submit">Заменить сессию</button>
  </form>
  <form id="verification-form" hidden>
    <p id="verification-attempts"></p>
    <p id="verification-last-error"></p>
    <div id="release-evidence-field" class="field">
      <label for="release-evidence">Проверенное свидетельство релиза</label>
      <textarea id="release-evidence" rows="3" maxlength="2000" required></textarea>
    </div>
    <button id="verify-release" class="button button-primary" type="submit">
      Отметить проверенным
    </button>
  </form>
  <details id="recovery-panel" class="icon-chevron" hidden>
    <summary>Восстановление задачи</summary>
    <form id="recovery-form">
      <div class="field">
        <label for="recovery-action">Действие</label>
        <select id="recovery-action"></select>
      </div>
      <div class="field">
        <label for="recovery-reason">Причина и подтверждённое состояние работы</label>
        <textarea id="recovery-reason" rows="3" maxlength="2000" required></textarea>
      </div>
      <label class="check">
        <input id="recovery-confirm" type="checkbox" required />
        Проверены предыдущие внешние действия. Нет неподтверждённой операции.
      </label>
      <button class="button button-secondary" type="submit">Восстановить</button>
    </form>
  </details>
  <section id="artifacts" hidden>
    <h3>Артефакты и результат</h3>
    <div class="field">
      <label for="artifact-select">Результат этапа</label>
      <select id="artifact-select"></select>
    </div>
    <textarea
      id="artifact-output"
      aria-label="Полный текст артефакта"
      rows="8"
      readonly
    ></textarea>
    <button id="copy-artifact" class="button button-secondary" type="button" disabled>
      Копировать полный артефакт
    </button>
  </section>
  <p id="verification-report" hidden></p>
  <p class="orchestrator-export-note">
    Отчёт содержит исходные инструкции, ссылки на чаты и полные артефакты. Сохраняйте его
    только в доверенном месте.
  </p>
  <div class="manager-actions orchestrator-history-heading">
    <button id="export-report" class="button button-secondary" type="button">
      Экспорт отчёта JSON
    </button>
    <button id="cancel-task" class="button button-secondary" type="button">
      Остановить локально
    </button>
    <button id="delete-task" class="button button-quiet" type="button">
      Удалить запись
    </button>
  </div>
</template>
