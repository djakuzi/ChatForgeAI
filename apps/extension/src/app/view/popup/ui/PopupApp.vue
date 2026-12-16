<script setup lang="ts">
import PopupChecks from './PopupChecks.vue';
import PopupEditorLimits from './PopupEditorLimits.vue';
import PopupEditorMain from './PopupEditorMain.vue';
import PopupEditorMarkers from './PopupEditorMarkers.vue';
import PopupEditorProfiles from './PopupEditorProfiles.vue';
import PopupEditorPrompts from './PopupEditorPrompts.vue';
import PopupEditorProtection from './PopupEditorProtection.vue';
import PopupJournal from './PopupJournal.vue';
import PopupParameters from './PopupParameters.vue';
import PopupStatusPanel from './PopupStatusPanel.vue';
</script>

<template>
  <Teleport to="#quick-main">
    <PopupEditorMain />
  </Teleport>
  <Teleport to="#quick-limits">
    <PopupEditorLimits />
  </Teleport>
  <Teleport to="#quick-protection">
    <PopupEditorProtection />
  </Teleport>
  <Teleport to="#quick-markers">
    <PopupEditorMarkers />
  </Teleport>
  <Teleport to="#quick-prompts">
    <PopupEditorPrompts />
  </Teleport>
  <Teleport to="#quick-profiles">
    <PopupEditorProfiles />
  </Teleport>
  <Teleport to="#parameter-summary">
    <PopupParameters />
  </Teleport>
  <Teleport to="#checks">
    <PopupChecks />
  </Teleport>
  <Teleport to="#log">
    <PopupJournal />
  </Teleport>
  <Teleport to=".run-panel">
    <PopupStatusPanel />
  </Teleport>
</template>
