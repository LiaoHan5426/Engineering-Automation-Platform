<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { Collapsible } from "../../ui/collapsible";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    defaultOpen?: boolean;
    class?: HTMLAttributes["class"];
  }>(),
  {
    defaultOpen: true,
  },
);
</script>

<template>
  <Collapsible :default-open="defaultOpen" :class="cn('ai-task', props.class)">
    <slot />
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-task {
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }
}
</style>
