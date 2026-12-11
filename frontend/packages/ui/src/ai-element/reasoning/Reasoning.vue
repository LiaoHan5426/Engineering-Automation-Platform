<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { computed, provide } from "vue";
import { Collapsible } from "../../ui/collapsible";
import { cn } from "../../lib/utils";
import { REASONING_CONTEXT_KEY } from "./context";

const props = withDefaults(
  defineProps<{
    defaultOpen?: boolean;
    open?: boolean;
    isStreaming?: boolean;
    duration?: number;
    class?: HTMLAttributes["class"];
  }>(),
  {
    defaultOpen: false,
    open: undefined,
    isStreaming: false,
    duration: undefined,
  },
);
const emit = defineEmits<{ "update:open": [value: boolean] }>();

provide(REASONING_CONTEXT_KEY, {
  isStreaming: computed(() => props.isStreaming),
  duration: computed(() => props.duration),
});
</script>

<template>
  <Collapsible
    :default-open="defaultOpen"
    :open="open"
    :class="cn('ai-reasoning', props.class)"
    @update:open="emit('update:open', Boolean($event))"
  >
    <slot />
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-reasoning {
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }
}
</style>
