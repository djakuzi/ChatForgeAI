<template>
  <h2 id="editor-title">Новый проект</h2>
  <form id="project-form">
    <section class="project-group" aria-labelledby="project-general-title">
      <h3 id="project-general-title">Основное</h3>
      <div class="field-row">
        <div class="field">
          <label for="project-name">Название</label>
          <input id="project-name" maxlength="200" required />
        </div>
        <div class="field">
          <label for="project-route">Ссылка на ChatGPT Project</label>
          <input
            id="project-route"
            placeholder="https://chatgpt.com/g/g-p-.../project"
            maxlength="2000"
            required
          />
        </div>
      </div>
      <div class="field">
        <label for="project-context"
          >Контекст проекта, документация, skills и правила</label
        >
        <textarea id="project-context" rows="5" maxlength="16000" required></textarea>
      </div>
    </section>
    <section class="project-group" aria-labelledby="project-release-title">
      <h3 id="project-release-title">Репозиторий и релизы</h3>
      <div class="field">
        <label for="github-repo">Публичный GitHub-репозиторий (необязательно)</label>
        <input id="github-repo" placeholder="owner/repository" maxlength="200" />
        <p>Если указан, релиз проверяется по GitHub API без токена.</p>
      </div>
      <div class="field">
        <label for="github-workflows">Обязательные CI workflows (необязательно)</label>
        <textarea id="github-workflows" rows="3" maxlength="1200"></textarea>
        <p>
          Имена файлов из .github/workflows, по одному на строку. Проверяются последние
          push-запуски для одобренного SHA. До 10 файлов.
        </p>
      </div>
      <label class="check">
        <input id="semver-policy" type="checkbox" />
        Строгое планирование SemVer (major / minor / patch)
      </label>
      <p>
        Manager выбирает базовый тег и тип релиза; целевой тег вычисляется до разработки.
      </p>
    </section>
    <section class="project-group" aria-labelledby="project-agents-title">
      <h3 id="project-agents-title">Команда и переходы</h3>
      <p>
        Выберите роль, чтобы изменить чат, инструкции и переходы. Первый агент — начальный
        этап.
      </p>
      <datalist id="open-chats"></datalist>
      <div id="agent-editor"></div>
      <button id="add-agent" class="button button-secondary" type="button">
        Добавить роль
      </button>
    </section>
    <section class="project-group" aria-labelledby="project-limits-title">
      <h3 id="project-limits-title">Лимиты выполнения</h3>
      <div id="limit-fields" class="orchestrator-limits"></div>
      <label class="check">
        <input id="membership" type="checkbox" required />
        Все назначенные чаты принадлежат указанному ChatGPT Project.
      </label>
    </section>
    <div class="manager-actions project-save">
      <button class="button button-primary" type="submit">Сохранить проект</button>
      <button id="cancel-editor" class="button button-secondary" type="button">
        Отмена
      </button>
    </div>
  </form>
</template>
