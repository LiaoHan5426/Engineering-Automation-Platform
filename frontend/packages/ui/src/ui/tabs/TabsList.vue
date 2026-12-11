<script setup lang="ts">
import type { TabsListProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed, inject } from "vue";
import { TabsList } from "reka-ui";
import { cn } from "../../lib/utils";
import { TABS_VARIANT_KEY } from "./context";

const props = defineProps<TabsListProps & { class?: HTMLAttributes["class"] }>();
const variant = inject(
  TABS_VARIANT_KEY,
  computed(() => "line" as const),
);
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
</script>

<template>
  <TabsList v-bind="delegated" :data-variant="variant" :class="cn('ui-tabs-list', props.class)">
    <slot />
  </TabsList>
</template>

<style scoped lang="scss">
.ui-tabs-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  width: 100%;
  color: var(--eap-muted);
  border-bottom: 1px solid var(--eap-border);

  &[data-variant="card"] {
    gap: 2px;
    align-items: flex-end;
  }

  &[data-variant="segmented"] {
    display: inline-flex;
    gap: 2px;
    width: auto;
    padding: 3px;
    background: var(--eap-soft, var(--eap-bg));
    border-bottom: none;
    border-radius: var(--eap-radius);
  }
}
</style>
