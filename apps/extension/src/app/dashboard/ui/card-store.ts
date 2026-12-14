import { defineStore } from 'pinia';
import { shallowRef } from 'vue';
import type { CardRow } from './card.type';

export const useDashboardCardStore = defineStore('dashboard-cards', () => {
  const rows = shallowRef<CardRow[]>([]);

  function render(value: CardRow[]) {
    rows.value = value;
  }

  function select(id: number, checked: boolean) {
    rows.value = rows.value.map((row) => (row.id === id ? { ...row, selected: checked } : row));
  }

  return { rows, render, select };
});
