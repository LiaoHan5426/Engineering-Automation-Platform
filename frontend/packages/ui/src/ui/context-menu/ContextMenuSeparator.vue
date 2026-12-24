<script setup lang="ts">
import type { ContextMenuSeparatorProps } from "reka-ui";
import { ContextMenuSeparator } from "reka-ui";

const props = defineProps<ContextMenuSeparatorProps>();
</script>

<template>
  <ContextMenuSeparator v-bind="props" class="eap-context-separator" />
</template>

<style lang="scss">
.eap-context-separator {
  height: 1px;
  margin: 4px -4px;
  background: var(--eap-border);
}
</style>
