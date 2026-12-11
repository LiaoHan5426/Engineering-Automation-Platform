<script setup lang="ts">
import type { DropdownMenuLabelProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { DropdownMenuLabel } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<
  DropdownMenuLabelProps & { class?: HTMLAttributes["class"]; inset?: boolean }
>();
</script>

<template>
  <DropdownMenuLabel
    v-bind="props"
    :class="cn('eap-dropdown-label', props.inset && 'eap-dropdown-item-inset', props.class)"
  >
    <slot />
  </DropdownMenuLabel>
</template>

<style lang="scss">
.eap-dropdown-label {
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--eap-text);
}
</style>
