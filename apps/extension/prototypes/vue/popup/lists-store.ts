import { defineStore } from 'pinia';
import { shallowRef } from 'vue';
import type { popupChecks } from '../../../src/app/popup/diagnostics-presenter';
import type { popupLogRow } from '../../../src/app/popup/journal-presenter';

type Checks = ReturnType<typeof popupChecks>['rows'];
type Logs = ReturnType<typeof popupLogRow>[];

export const usePopupListsStore = defineStore('popup-lists', () => {
  const checks = shallowRef<Checks>([]);
  const journal = shallowRef({ rows: [] as Logs, count: 0 });

  function renderChecks(rows: Checks) {
    checks.value = rows;
  }

  function renderLogs(rows: Logs, count: number) {
    journal.value = { rows, count };
  }

  return { checks, journal, renderChecks, renderLogs };
});
