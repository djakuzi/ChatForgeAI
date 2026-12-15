<script setup lang="ts">
import type { DashboardMetricsData } from './dashboard-view.type';

defineProps<{ metrics: DashboardMetricsData }>();
</script>

<template>
  <div>
    <span>Открыто чатов</span><strong id="metric-total">{{ metrics.total }}</strong>
  </div>
  <div>
    <span>В работе</span><strong id="metric-running">{{ metrics.running }}</strong>
  </div>
  <div>
    <span>На паузе</span><strong id="metric-paused">{{ metrics.paused }}</strong>
  </div>
  <div>
    <span>В очереди</span><strong id="metric-queued">{{ metrics.queued }}</strong>
  </div>
</template>
