<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <div :class="cn('ai-attachment', props.class)">
    <slot />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-attachment {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    padding: 3px 8px;
    font-size: 12px;
    color: var(--eap-text);
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 6px;
  }
}
</style>
