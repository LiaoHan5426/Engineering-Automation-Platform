<script setup lang="ts">
import type { DropdownMenuItemEmits, DropdownMenuItemProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { DropdownMenuItem, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<
  DropdownMenuItemProps & { class?: HTMLAttributes["class"]; inset?: boolean }
>();
const emits = defineEmits<DropdownMenuItemEmits>();
const delegated = computed(() => {
  const { class: _class, inset: _inset, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <DropdownMenuItem
    v-bind="forwarded"
    :class="cn('eap-dropdown-item', props.inset && 'eap-dropdown-item-inset', props.class)"
  >
    <slot />
  </DropdownMenuItem>
</template>

<style lang="scss">
.eap-dropdown-item {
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
.eap-dropdown-item-inset {
  padding-left: 28px;
}
</style>
