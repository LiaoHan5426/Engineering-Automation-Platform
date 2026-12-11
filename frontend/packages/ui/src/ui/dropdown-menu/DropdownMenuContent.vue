<script setup lang="ts">
import type { DropdownMenuContentEmits, DropdownMenuContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { DropdownMenuContent, DropdownMenuPortal, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<DropdownMenuContentProps & { class?: HTMLAttributes["class"] }>(),
  { align: "start", sideOffset: 4 },
);
const emits = defineEmits<DropdownMenuContentEmits>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <DropdownMenuPortal>
    <DropdownMenuContent v-bind="forwarded" :class="cn('eap-dropdown-content', props.class)">
      <slot />
    </DropdownMenuContent>
  </DropdownMenuPortal>
</template>

<style lang="scss">
.eap-dropdown-content {
  z-index: 60;
  min-width: 180px;
  max-width: calc(100vw - 24px);
  max-height: min(384px, var(--reka-dropdown-menu-content-available-height, 384px));
  padding: 4px;
  overflow: auto;
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: 10px;
  box-shadow: var(--eap-shadow-md);
}
</style>
