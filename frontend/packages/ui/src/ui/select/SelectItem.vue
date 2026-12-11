<script setup lang="ts">
import type { SelectItemProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { SelectItem, SelectItemIndicator, SelectItemText } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<SelectItemProps & { class?: HTMLAttributes["class"] }>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
</script>

<template>
  <SelectItem v-bind="delegated" :class="cn('eap-select-item', props.class)">
    <SelectItemText><slot /></SelectItemText>
    <SelectItemIndicator class="eap-select-item-indicator">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
    </SelectItemIndicator>
  </SelectItem>
</template>

<style lang="scss">
.eap-select-item {
  position: relative;
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 7px 8px 7px 26px;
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
.eap-select-item-indicator {
  position: absolute;
  left: 8px;
  display: inline-grid;
  place-items: center;

  svg {
    width: 13px;
    height: 13px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}
</style>
