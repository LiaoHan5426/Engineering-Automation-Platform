<script setup lang="ts">
import type { PopoverContentEmits, PopoverContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { PopoverContent, PopoverPortal, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<PopoverContentProps & { class?: HTMLAttributes["class"] }>(),
  {
    align: "start",
    side: "top",
    sideOffset: 6,
  },
);
const emits = defineEmits<PopoverContentEmits>();
const forwarded = useForwardPropsEmits(props, emits);
</script>

<template>
  <PopoverPortal>
    <PopoverContent v-bind="forwarded" :class="cn('eap-shadcn-popover-content', props.class)">
      <slot />
    </PopoverContent>
  </PopoverPortal>
</template>

<style scoped lang="scss">
:global(.eap-shadcn-popover-content) {
  z-index: 60;
  min-width: 240px;
  max-width: calc(100vw - 24px);
  padding: 12px;
  color: var(--eap-text);
  outline: none;
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: 10px;
  box-shadow: var(--eap-shadow-md);
}
</style>
