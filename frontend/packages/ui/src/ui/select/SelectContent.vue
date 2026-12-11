<script setup lang="ts">
import type { SelectContentEmits, SelectContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { SelectContent, SelectPortal, SelectViewport, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<SelectContentProps & { class?: HTMLAttributes["class"] }>(),
  { position: "popper", sideOffset: 4 },
);
const emits = defineEmits<SelectContentEmits>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <SelectPortal>
    <SelectContent v-bind="forwarded" :class="cn('eap-select-content', props.class)">
      <SelectViewport class="eap-select-viewport">
        <slot />
      </SelectViewport>
    </SelectContent>
  </SelectPortal>
</template>

<style lang="scss">
.eap-select-content {
  z-index: 60;
  min-width: 160px;
  max-width: calc(100vw - 24px);
  max-height: min(320px, var(--reka-select-content-available-height, 320px));
  overflow: hidden;
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: 10px;
  box-shadow: var(--eap-shadow-md);
}
.eap-select-viewport {
  padding: 4px;
}
</style>
