<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { CollapsibleContent } from "../../ui/collapsible";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <CollapsibleContent :class="cn('ai-tool-content', props.class)">
    <slot />
  </CollapsibleContent>
</template>

<style scoped lang="scss">
@layer components {
  .ai-tool-content {
    display: grid;
    gap: 8px;
    padding: 8px 12px 12px;
    border-top: 1px solid var(--eap-border);

    &[data-state="closed"],
    &[hidden] {
      display: none;
    }
  }
}
</style>
