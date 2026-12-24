<script setup lang="ts">
import type { ContextMenuLabelProps } from "reka-ui";
import { ContextMenuLabel } from "reka-ui";

const props = defineProps<ContextMenuLabelProps>();
</script>

<template>
  <ContextMenuLabel v-bind="props" class="eap-context-label">
    <slot />
  </ContextMenuLabel>
</template>

<style lang="scss">
.eap-context-label {
  padding: 6px 8px 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--eap-muted);
}
</style>
