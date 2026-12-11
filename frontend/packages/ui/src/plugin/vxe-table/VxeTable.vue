<script setup lang="ts">
import { computed } from "vue";
import type { VxeGridApi } from "./api";
import { VxeColumn, VxeTable as RawVxeTable } from "./components";
import type { VxeTableColumn } from "./types";
import VxeGridView from "./use-vxe-grid.vue";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    api?: VxeGridApi;
    columns?: readonly VxeTableColumn<Record<string, unknown>>[];
    rows?: readonly Record<string, unknown>[];
    data?: readonly Record<string, unknown>[];
    rowKey?: string;
    emptyText?: string;
    rowConfig?: Record<string, unknown>;
  }>(),
  {
    emptyText: "暂无数据",
  },
);

const resolvedData = computed(() => (props.rows ?? props.data ?? []) as Record<string, unknown>[]);

const resolvedRowConfig = computed(() => {
  if (!props.rowKey) return props.rowConfig;
  return { keyField: props.rowKey, ...props.rowConfig };
});

function cellText(column: VxeTableColumn<Record<string, unknown>>, row: Record<string, unknown>) {
  if (column.value) return String(column.value(row));
  const raw = row[column.key];
  return raw === null || raw === undefined ? "" : String(raw);
}
</script>

<template>
  <VxeGridView v-if="props.api" v-bind="$attrs" :api="props.api">
    <template v-for="(_, slotName) in $slots" :key="slotName" #[slotName]="slotProps">
      <slot :name="slotName" v-bind="slotProps ?? {}" />
    </template>
  </VxeGridView>
  <RawVxeTable
    v-else
    v-bind="$attrs"
    :data="resolvedData"
    :row-config="resolvedRowConfig"
    :empty-text="props.emptyText"
  >
    <template v-if="props.columns">
      <VxeColumn
        v-for="column in props.columns"
        :key="column.key"
        :field="column.key"
        :title="column.label"
        :align="column.align"
      >
        <template #header>
          <slot :name="`head-${column.key}`" :column="column">{{ column.label }}</slot>
        </template>
        <template #default="{ row }">
          <slot :name="`cell-${column.key}`" :row="row" :column="column">
            {{ cellText(column, row) }}
          </slot>
        </template>
      </VxeColumn>
    </template>
    <slot v-else />
    <template v-if="$slots.empty || props.columns" #empty>
      <slot name="empty">{{ props.emptyText }}</slot>
    </template>
  </RawVxeTable>
</template>
