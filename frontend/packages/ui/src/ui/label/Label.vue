<script setup lang="ts">
import type { LabelProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { Label } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<LabelProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <Label v-bind="props" :class="cn('ui-label', props.class)"><slot /></Label>
</template>

<style scoped lang="scss">
.ui-label {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--eap-text);
}
</style>
