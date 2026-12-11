<script setup lang="ts">
import type { DropdownMenuSeparatorProps } from "reka-ui";
import { DropdownMenuSeparator } from "reka-ui";

const props = defineProps<DropdownMenuSeparatorProps>();
</script>

<template>
  <DropdownMenuSeparator v-bind="props" class="eap-dropdown-separator" />
</template>

<style lang="scss">
.eap-dropdown-separator {
  height: 1px;
  margin: 4px -4px;
  background: var(--eap-border);
}
</style>
