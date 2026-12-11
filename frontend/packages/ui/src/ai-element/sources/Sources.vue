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
    defaultOpen: false,
  },
);
</script>

<template>
  <Collapsible :default-open="defaultOpen" :class="cn('ai-sources', props.class)">
    <slot />
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-sources {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 12px;
  }
}
</style>
