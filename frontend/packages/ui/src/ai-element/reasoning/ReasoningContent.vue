<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { CollapsibleContent } from "../../ui/collapsible";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <CollapsibleContent :class="cn('ai-reasoning-content', props.class)">
    <slot />
  </CollapsibleContent>
</template>

<style scoped lang="scss">
@layer components {
  .ai-reasoning-content {
    padding: 0 10px 10px;
    overflow: hidden;
    font-size: 12px;
    line-height: 1.5;
    color: var(--eap-muted);
    white-space: pre-wrap;

    &[data-state="closed"],
    &[hidden] {
      padding: 0;
    }
  }
}
</style>
