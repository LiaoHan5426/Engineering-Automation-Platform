<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { CollapsibleContent } from "../../ui/collapsible";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <CollapsibleContent :class="cn('ai-cot-content', props.class)">
    <slot />
  </CollapsibleContent>
</template>

<style scoped lang="scss">
@layer components {
  .ai-cot-content {
    display: grid;
    gap: 8px;
    padding: 0 12px 12px;
  }
}
</style>
