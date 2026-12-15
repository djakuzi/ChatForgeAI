<script setup lang="ts">
import { shallowRef } from 'vue';
import DashboardMetrics from './DashboardMetrics.vue';
import DashboardToolbar from './DashboardToolbar.vue';
import type {
  DashboardControlsData,
  DashboardGroupAction,
  DashboardMetricsData,
} from './dashboard-view.type';

defineProps<{
  metricsTarget: Element;
  onSelect: (checked: boolean) => void;
  onAction: (action: DashboardGroupAction) => void;
}>();

const metrics = shallowRef<DashboardMetricsData>();
const controls = shallowRef<DashboardControlsData>();

function render(nextMetrics: DashboardMetricsData, nextControls: DashboardControlsData) {
  metrics.value = nextMetrics;
  controls.value = nextControls;
}

defineExpose({ render });
</script>

<template>
  <DashboardToolbar
    v-if="controls"
    :controls="controls"
    @select="onSelect"
    @action="onAction"
  />
  <Teleport :to="metricsTarget">
    <DashboardMetrics v-if="metrics" :metrics="metrics" />
  </Teleport>
</template>
