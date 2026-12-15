<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { useConsentStore } from './consent-store';

const store = useConsentStore();
onMounted(() => store.start());
onBeforeUnmount(() => store.dispose());
</script>

<template>
  <main class="privacy-page" aria-labelledby="privacy-title">
    <header class="privacy-heading">
      <p>ChatForge AI</p>
      <h1 id="privacy-title">Конфиденциальность</h1>
      <p>Перед использованием расширения ознакомьтесь с обработкой данных.</p>
    </header>
    <dl class="privacy-details">
      <div>
        <dt>Диалоги</dt>
        <dd>Расширение читает ответы, обрабатывает промпты и адреса выбранных чатов.</dd>
      </div>
      <div>
        <dt>Локальные данные</dt>
        <dd>Настройки, профили, история сессий, задачи и результаты хранятся в Chrome.</dd>
      </div>
      <div>
        <dt>Передача</dt>
        <dd>
          Сообщения и контекст передаются в ChatGPT. Автоматическая цепочка Orchestrator (Beta)
          может формировать контекст из предыдущих результатов и передавать его между назначенными
          чатами. Проверки публичных релизов и CI передают идентификаторы репозитория и ревизии в
          GitHub API. Экспорт и копирование выполняются по вашему действию.
        </dd>
      </div>
    </dl>
    <p class="privacy-note">
      Согласие не запускает автоматизацию и не заменяет разрешения Chrome или условия сторонних
      сервисов. Отозвать его можно в этом разделе.
    </p>
    <p class="privacy-note">
      Отзыв согласия останавливает обработку, но не удаляет сохранённые данные. Профили, историю,
      завершённые и отменённые задачи можно удалять в соответствующих разделах. Для полного удаления
      локальных данных воспользуйтесь удалением расширения в Chrome. Это не удаляет диалоги ChatGPT,
      экспортированные файлы и содержимое буфера обмена.
    </p>
    <a
      id="privacy-policy"
      target="_blank"
      rel="noopener noreferrer"
      :hidden="!store.view.policyUrl"
      :href="store.view.policyUrl ?? undefined"
    >
      Политика конфиденциальности
    </a>
    <p id="privacy-status" role="status">{{ store.view.status }}</p>
    <p id="privacy-draft" class="privacy-note" :hidden="!store.view.draft">
      Документы готовятся к публикации. Этот экран пока не меняет обработку данных расширением.
    </p>
    <p id="privacy-recovery-note" class="privacy-note" :hidden="!store.view.stopping">
      Повторите остановку. Если вкладка не отвечает, закройте её и попробуйте снова. Уже
      отправленные запросы не отменяются. После нового согласия откройте интерфейс заново и
      перезагрузите вкладки ChatGPT перед ручным запуском.
    </p>
    <p id="privacy-error" role="alert" :hidden="!store.view.error">{{ store.view.error }}</p>
    <div class="privacy-actions">
      <button
        id="privacy-decline"
        class="button button-secondary"
        type="button"
        :hidden="store.view.accepted"
        :disabled="!store.view.canDecline"
        @click="store.request('decide', 'declined')"
      >
        Отказаться
      </button>
      <button
        id="privacy-accept"
        class="button button-primary"
        type="button"
        :hidden="store.view.accepted"
        :disabled="!store.view.canAccept"
        @click="store.request('decide', 'accepted')"
      >
        Согласен
      </button>
      <button
        id="privacy-revoke"
        class="button button-secondary"
        type="button"
        :hidden="!store.view.accepted"
        :disabled="!store.view.canRevoke"
        @click="store.request('decide', 'revoked')"
      >
        Отозвать согласие
      </button>
      <button
        id="privacy-recover"
        class="button button-primary"
        type="button"
        :hidden="!store.view.stopping"
        :disabled="!store.view.canRecover"
        @click="store.request('recover')"
      >
        Повторить остановку
      </button>
      <button
        id="privacy-refresh"
        class="button button-secondary"
        type="button"
        :hidden="!store.view.error"
        :disabled="store.view.busy"
        @click="store.request('get')"
      >
        Проверить состояние
      </button>
    </div>
  </main>
</template>
