<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { CollapsibleContent } from "../../ui/collapsible";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <CollapsibleContent :class="cn('ai-trace-content', props.class)">
    <slot />
  </CollapsibleContent>
</template>

<style scoped lang="scss">
@layer components {
  .ai-trace-content {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
}
</style>
