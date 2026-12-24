<script setup lang="ts">
import type { ContextMenuItemEmits, ContextMenuItemProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { ContextMenuItem, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<
  ContextMenuItemProps & { class?: HTMLAttributes["class"]; inset?: boolean }
>();
const emits = defineEmits<ContextMenuItemEmits>();
const delegated = computed(() => {
  const { class: _class, inset: _inset, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <ContextMenuItem
    v-bind="forwarded"
    :class="cn('eap-context-item', props.inset && 'eap-context-item-inset', props.class)"
  >
    <slot />
  </ContextMenuItem>
</template>

<style lang="scss">
.eap-context-item {
  position: relative;
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 7px 8px;
  font-size: 13px;
  cursor: pointer;
  outline: none;
  border-radius: 6px;

  &[data-highlighted] {
    background: var(--eap-action-hover);
  }
  &[data-disabled] {
    cursor: default;
    opacity: 0.5;
  }
}
.eap-context-item-inset {
  padding-left: 28px;
}
</style>
