<script setup lang="ts">
import type { SelectSeparatorProps } from "reka-ui";
import { SelectSeparator } from "reka-ui";

const props = defineProps<SelectSeparatorProps>();
</script>

<template>
  <SelectSeparator v-bind="props" class="eap-select-separator" />
</template>

<style lang="scss">
.eap-select-separator {
  height: 1px;
  margin: 4px 0;
  background: var(--eap-border);
}
</style>
