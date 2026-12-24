<script setup lang="ts">
import type { ContextMenuContentEmits, ContextMenuContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { ContextMenuContent, ContextMenuPortal, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

defineOptions({ inheritAttrs: false });

const props = defineProps<ContextMenuContentProps & { class?: HTMLAttributes["class"] }>();
const emits = defineEmits<ContextMenuContentEmits>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <ContextMenuPortal>
    <ContextMenuContent v-bind="forwarded" :class="cn('eap-context-content', props.class)">
      <slot />
    </ContextMenuContent>
  </ContextMenuPortal>
</template>

<style lang="scss">
.eap-context-content {
  z-index: 80;
  min-width: 180px;
  max-width: calc(100vw - 24px);
  max-height: min(384px, var(--reka-context-menu-content-available-height, 384px));
  padding: 4px;
  overflow: auto;
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: 10px;
  box-shadow: var(--eap-shadow-md);
}
</style>
