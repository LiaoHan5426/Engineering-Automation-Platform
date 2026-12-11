<script setup lang="ts">
import type { AccordionTriggerProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { AccordionHeader, AccordionTrigger } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<AccordionTriggerProps & { class?: HTMLAttributes["class"] }>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
</script>

<template>
  <AccordionHeader class="ui-accordion-header">
    <AccordionTrigger v-bind="delegated" :class="cn('ui-accordion-trigger', props.class)">
      <slot />
      <svg class="ui-accordion-chevron" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </AccordionTrigger>
  </AccordionHeader>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-accordion-header {
  display: flex;
  margin: 0;
}
.ui-accordion-trigger {
  display: flex;
  flex: 1;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  color: var(--eap-text);
  cursor: pointer;
  background: transparent;
  border: 0;
  @include theme.focus-ring(2px);

  &[data-state="open"] .ui-accordion-chevron {
    transform: rotate(180deg);
  }
}
.ui-accordion-chevron {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.15s ease;
}
</style>
