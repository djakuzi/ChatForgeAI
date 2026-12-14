<script setup lang="ts">
import OptionsAppearance from './OptionsAppearance.vue';
import OptionsContinuation from './OptionsContinuation.vue';
import OptionsDiagnostics from './OptionsDiagnostics.vue';
import OptionsLimits from './OptionsLimits.vue';
import OptionsMarkers from './OptionsMarkers.vue';
import OptionsNavigation from './OptionsNavigation.vue';
import OptionsPrompts from './OptionsPrompts.vue';
import OptionsRecovery from './OptionsRecovery.vue';
import OptionsSmartTask from './OptionsSmartTask.vue';
import OptionsStop from './OptionsStop.vue';
</script>

<template>
  <Teleport to=".settings-nav">
    <OptionsNavigation />
  </Teleport>
  <section class="settings-section" aria-labelledby="appearance-title">
    <div class="section-intro">
      <h2 id="appearance-title">Внешний вид</h2>
      <p>Выберите тему для всех окон расширения.</p>
    </div>
    <fieldset class="theme-picker">
      <OptionsAppearance />
    </fieldset>
  </section>
  <section class="settings-section" aria-labelledby="smart-title">
    <div class="section-intro">
      <h2 id="smart-title">Smart Task</h2>
      <p>Режим одиночных чатов. Настройки AI Orchestrator не затрагиваются.</p>
    </div>
    <div class="section-fields">
      <OptionsSmartTask />
    </div>
  </section>
  <section class="settings-section" aria-labelledby="recovery-title">
    <div class="section-intro">
      <h2 id="recovery-title">Восстановление</h2>
      <p>Технические сбои в активном Smart Task, отдельно от ошибок модели.</p>
    </div>
    <div class="section-fields">
      <OptionsRecovery />
    </div>
  </section>
  <section class="settings-section" aria-labelledby="markers-title">
    <div class="section-intro">
      <h2 id="markers-title">Маркеры Smart Task</h2>
      <p>Уникальные значения статусов. Применяются при следующем запуске.</p>
    </div>
    <div class="section-fields">
      <OptionsMarkers />
    </div>
  </section>
  <section class="settings-section" aria-labelledby="prompts-title">
    <div class="section-intro">
      <h2 id="prompts-title">Промпты Smart Task</h2>
      <p>Настройте отправляемые сообщения и поведение после обычного ответа.</p>
    </div>
    <div class="section-fields">
      <OptionsPrompts />
    </div>
  </section>
  <section class="settings-section" aria-labelledby="continuation-title">
    <div class="section-intro">
      <h2 id="continuation-title">Основные параметры</h2>
      <p>Что отправить после ответа ChatGPT.</p>
    </div>
    <div class="section-fields">
      <OptionsContinuation />
    </div>
  </section>
  <section class="settings-section" aria-labelledby="limits-title">
    <div class="section-intro">
      <h2 id="limits-title">Лимиты запуска</h2>
      <p>Количество отправок и общая продолжительность запуска, включая паузы.</p>
    </div>
    <div class="section-fields">
      <OptionsLimits />
    </div>
  </section>
  <section class="settings-section" aria-labelledby="stop-title">
    <div class="section-intro">
      <h2 id="stop-title">Завершение Classic</h2>
      <p>Стоп-слово классического режима.</p>
    </div>
    <div class="section-fields">
      <OptionsStop />
    </div>
  </section>
  <details class="advanced">
    <summary>
      <span id="diagnostics-title">Диагностика и дополнительные параметры</span
      ><span class="ui-icon icon-chevron chevron" aria-hidden="true"></span>
    </summary>
    <div class="advanced-content">
      <OptionsDiagnostics />
    </div>
  </details>
  <div class="settings-footer">
    <button class="button button-primary" type="submit">Сохранить настройки</button
    ><button class="button button-quiet" type="button" id="reset">По умолчанию</button>
    <p id="notice" role="status" aria-live="polite"></p>
  </div>
</template>
