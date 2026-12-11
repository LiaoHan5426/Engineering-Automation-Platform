<script setup lang="ts">
import type { SelectLabelProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { SelectLabel } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<SelectLabelProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <SelectLabel v-bind="props" :class="cn('eap-select-label', props.class)"><slot /></SelectLabel>
</template>

<style lang="scss">
.eap-select-label {
  padding: 6px 8px 6px 26px;
  font-size: 12px;
  font-weight: 600;
  color: var(--eap-muted);
}
</style>
