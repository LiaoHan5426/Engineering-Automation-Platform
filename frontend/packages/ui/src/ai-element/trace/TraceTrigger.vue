<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { CollapsibleTrigger } from "../../ui/collapsible";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <CollapsibleTrigger :class="cn('ai-trace-trigger', props.class)">
    <slot />
  </CollapsibleTrigger>
</template>

<style scoped lang="scss">
@layer components {
  .ai-trace-trigger {
    display: flex;
    gap: 6px;
    align-items: center;
    padding: 3px 6px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--eap-text);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;
    border-radius: 4px;
  }

  .ai-trace-trigger:hover {
    background: var(--eap-surface);
  }
}
</style>
