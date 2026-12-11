<script setup lang="ts">
import type { AccordionContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { AccordionContent } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<AccordionContentProps & { class?: HTMLAttributes["class"] }>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
</script>

<template>
  <AccordionContent v-bind="delegated" :class="cn('ui-accordion-content', props.class)">
    <div class="ui-accordion-content-inner"><slot /></div>
  </AccordionContent>
</template>

<style scoped lang="scss">
.ui-accordion-content {
  overflow: hidden;
  font-size: 13px;
}
.ui-accordion-content-inner {
  padding-bottom: 12px;
}
</style>
