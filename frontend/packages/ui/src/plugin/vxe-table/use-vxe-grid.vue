<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useSlots, watchEffect } from "vue";
import { cn } from "../../lib/utils";
import type { VxeGridApi } from "./api";
import { VxeGrid } from "./components";
import type { VxeGridInstance, VxeGridListeners, VxeGridProps, VxeTableGridOptions } from "./types";

interface Props extends VxeGridProps {
  api?: VxeGridApi;
}

const props = withDefaults(defineProps<Props>(), {});
const slots = useSlots();
const gridRef = ref<VxeGridInstance | null>(null);

const mergedState = computed<VxeGridProps>(() => {
  const apiState = props.api?.state.value ?? {};
  return {
    tableTitle: props.tableTitle ?? apiState.tableTitle,
    tableTitleHelp: props.tableTitleHelp ?? apiState.tableTitleHelp,
    gridClass: props.gridClass ?? apiState.gridClass,
    gridOptions:
      apiState.gridOptions || props.gridOptions
        ? { ...apiState.gridOptions, ...props.gridOptions }
        : undefined,
    gridEvents:
      apiState.gridEvents || props.gridEvents
        ? { ...apiState.gridEvents, ...props.gridEvents }
        : undefined,
  };
});

const options = computed<VxeTableGridOptions>(() => {
  const opts = mergedState.value.gridOptions ?? {};
  const hasButtonsSlot = Boolean(mergedState.value.tableTitle || slots["toolbar-buttons"]);
  const hasToolsSlot = Boolean(slots["toolbar-tools"]);
  if (!hasButtonsSlot && !hasToolsSlot) {
    return opts;
  }
  const nextSlots = { ...opts.toolbarConfig?.slots };
  if (hasButtonsSlot && !nextSlots.buttons) {
    nextSlots.buttons = "toolbar-buttons";
  }
  if (hasToolsSlot && !nextSlots.tools) {
    nextSlots.tools = "toolbar-tools";
  }
  return {
    ...opts,
    toolbarConfig: {
      ...opts.toolbarConfig,
      slots: nextSlots,
    },
  };
});

const events = computed<VxeGridListeners>(() => mergedState.value.gridEvents ?? {});

const slotNames = computed(() => Object.keys(slots).filter((name) => name !== "toolbar-buttons"));

watchEffect(() => {
  if (props.api) {
    props.api.mount(gridRef.value);
  }
});

onBeforeUnmount(() => {
  props.api?.unmount();
});
</script>

<template>
  <div :class="cn('eap-vxe-grid', mergedState.gridClass)">
    <VxeGrid ref="gridRef" v-bind="options" v-on="events">
      <template v-for="slotName in slotNames" :key="slotName" #[slotName]="slotProps">
        <slot :name="slotName" v-bind="slotProps ?? {}" />
      </template>

      <template
        v-if="slots['toolbar-buttons'] || mergedState.tableTitle"
        #toolbar-buttons="slotProps"
      >
        <slot v-if="slots['toolbar-buttons']" name="toolbar-buttons" v-bind="slotProps ?? {}" />
        <div v-else class="eap-vxe-grid-title">
          <span>{{ mergedState.tableTitle }}</span>
          <span v-if="mergedState.tableTitleHelp" class="eap-vxe-grid-help">
            {{ mergedState.tableTitleHelp }}
          </span>
        </div>
      </template>
    </VxeGrid>
  </div>
</template>

<style lang="scss">
@use "./style";
</style>
