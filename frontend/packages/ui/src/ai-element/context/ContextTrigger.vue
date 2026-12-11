<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { PopoverTrigger } from "../../ui/popover";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <PopoverTrigger :class="cn('ai-ctx-trigger', props.class)">
    <slot />
  </PopoverTrigger>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ctx-trigger {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    padding: 2px 8px;
    font-size: 11px;
    color: var(--eap-muted);
    cursor: pointer;
    background: var(--eap-bg);
    border: 1px solid var(--eap-border);
    border-radius: 999px;
  }

  .ai-ctx-trigger:hover {
    color: var(--eap-text);
  }
}
</style>
