<script setup lang="ts">
import type { RadioGroupItemProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { RadioGroupIndicator, RadioGroupItem } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<RadioGroupItemProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <RadioGroupItem v-bind="props" :class="cn('ui-radio-item', props.class)">
    <RadioGroupIndicator class="ui-radio-indicator" />
  </RadioGroupItem>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-radio-item {
  display: inline-grid;
  flex-shrink: 0;
  place-items: center;
  width: 18px;
  height: 18px;
  padding: 0;
  cursor: pointer;
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: 50%;
  @include theme.focus-ring(2px);

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
}
.ui-radio-indicator {
  width: 8px;
  height: 8px;
  background: var(--eap-accent);
  border-radius: 50%;
}
</style>
