<script setup lang="ts">
import type { AccordionItemProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { AccordionItem } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<AccordionItemProps & { class?: HTMLAttributes["class"] }>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
</script>

<template>
  <AccordionItem v-bind="delegated" :class="cn('ui-accordion-item', props.class)">
    <slot />
  </AccordionItem>
</template>

<style scoped lang="scss">
.ui-accordion-item {
  border-bottom: 1px solid var(--eap-border);
}
</style>
