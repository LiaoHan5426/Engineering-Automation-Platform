<script setup lang="ts">
import type { TooltipContentEmits, TooltipContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { TooltipContent, TooltipPortal, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<TooltipContentProps & { class?: HTMLAttributes["class"] }>(),
  { sideOffset: 6 },
);
const emits = defineEmits<TooltipContentEmits>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <TooltipPortal>
    <TooltipContent v-bind="forwarded" :class="cn('eap-tooltip-content', props.class)">
      <slot />
    </TooltipContent>
  </TooltipPortal>
</template>

<style lang="scss">
.eap-tooltip-content {
  z-index: 70;
  max-width: min(320px, calc(100vw - 24px));
  padding: 6px 9px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--eap-on-accent);
  background: var(--eap-text);
  border-radius: 6px;
  box-shadow: var(--eap-shadow-md);
}
</style>
