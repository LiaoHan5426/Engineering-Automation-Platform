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
    defaultOpen: false,
    open: undefined,
  },
);

const emit = defineEmits<{ "update:open": [value: boolean] }>();
</script>

<template>
  <Collapsible
    :default-open="defaultOpen"
    :open="open"
    :class="cn('ai-cot-root', props.class)"
    @update:open="emit('update:open', Boolean($event))"
  >
    <slot />
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-cot-root {
    display: flex;
    flex-direction: column;
    gap: 4px;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }
}
</style>
