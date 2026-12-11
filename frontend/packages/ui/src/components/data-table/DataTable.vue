<script setup lang="ts">
import type { DataTableColumn } from "./types";
import VxeTable from "../../plugin/vxe-table/VxeTable.vue";

/**
 * Compatibility wrapper around `VxeTable` with `columns` / `rows`.
 * Prefer `<VxeTable :columns="..." :rows="..." />` or `useVxeGrid(...)` directly.
 */
const props = withDefaults(
  defineProps<{
    columns: readonly DataTableColumn<Record<string, unknown>>[];
    rows: readonly Record<string, unknown>[];
    rowKey: string;
    emptyText?: string;
  }>(),
  { emptyText: "暂无数据" },
);
</script>

<template>
  <VxeTable
    :columns="props.columns"
    :rows="props.rows"
    :row-key="props.rowKey"
    :empty-text="props.emptyText"
  >
    <template v-for="(_, slotName) in $slots" :key="slotName" #[slotName]="slotProps">
      <slot :name="slotName" v-bind="slotProps ?? {}" />
    </template>
  </VxeTable>
</template>
