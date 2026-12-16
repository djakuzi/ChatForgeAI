<script setup lang="ts">
import { usePopupParametersStore } from './parameters-store';

const store = usePopupParametersStore();
</script>

<template>
  <div>
    <dt id="param-message-label">Сообщение</dt>
    <dd id="param-message" :title="store.parameters ? String(store.parameters.message) : undefined">
      {{ store.parameters?.message ?? '' }}
    </dd>
  </div>
  <div>
    <dt>Задержка</dt>
    <dd id="param-delay">{{ store.parameters?.delay ?? '' }}</dd>
  </div>
  <div>
    <dt id="param-stop-label">{{ store.parameters?.stopLabel ?? 'Стоп-слово' }}</dt>
    <dd id="param-stop" :title="store.parameters?.stop">{{ store.parameters?.stop ?? '' }}</dd>
  </div>
  <div>
    <dt>Лимит отправок</dt>
    <dd id="param-limit">{{ store.parameters?.limit ?? '' }}</dd>
  </div>
  <div id="time-limit-field" :hidden="store.parameters?.timeHidden ?? true">
    <dt>Лимит времени</dt>
    <dd id="param-time-limit">{{ store.parameters?.timeLimit ?? '' }}</dd>
  </div>
</template>
