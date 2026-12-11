<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { PopoverTrigger } from "../../ui/popover";
import { cn } from "../../lib/utils";

const props = defineProps<{
  disabled?: boolean;
  class?: HTMLAttributes["class"];
}>();
</script>

<template>
  <PopoverTrigger :disabled="disabled" :class="cn('ai-ms-trigger', props.class)">
    <slot />
  </PopoverTrigger>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ms-trigger {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    padding: 4px 10px;
    font-size: 12px;
    color: var(--eap-text);
    cursor: pointer;
    background: var(--eap-bg);
    border: 1px solid var(--eap-border);
    border-radius: 6px;
  }

  .ai-ms-trigger:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
}
</style>
