<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { Collapsible } from "../../ui/collapsible";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    defaultOpen?: boolean;
    open?: boolean;
    class?: HTMLAttributes["class"];
  }>(),
  {
    defaultOpen: true,
    open: undefined,
  },
);

const emit = defineEmits<{ "update:open": [value: boolean] }>();
</script>

<template>
  <Collapsible
    :default-open="defaultOpen"
    :open="open"
    :class="cn('ai-trace-root', props.class)"
    @update:open="emit('update:open', Boolean($event))"
  >
    <slot />
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-trace-root {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-family: ui-monospace, monospace;
    font-size: 11px;
  }
}
</style>
