<script setup lang="ts">
import type { SelectTriggerProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { SelectIcon, SelectTrigger } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<SelectTriggerProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <SelectTrigger v-bind="props" :class="cn('ui-select-trigger', props.class)">
    <slot />
    <SelectIcon as-child>
      <svg class="ui-select-chevron" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </SelectIcon>
  </SelectTrigger>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

// In the components layer (like Button and the other primitives) so layered
// consumer overrides can size the trigger; unlayered rules would win instead.
@layer components {
  .ui-select-trigger {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 36px;
    padding: 8px 10px;
    font: inherit;
    font-size: 13px;
    color: var(--eap-text);
    cursor: pointer;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: var(--eap-control-radius);
    @include theme.focus-ring(2px);

    &:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }
    &[data-placeholder] {
      color: var(--eap-muted);
    }
  }
  .ui-select-chevron {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    opacity: 0.6;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}
</style>
