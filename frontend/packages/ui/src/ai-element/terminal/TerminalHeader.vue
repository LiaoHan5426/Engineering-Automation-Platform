<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <header :class="cn('ai-terminal-head', props.class)">
    <slot />
  </header>
</template>

<style scoped lang="scss">
@layer components {
  .ai-terminal-head {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    font-size: 11px;
    color: var(--eap-muted);
    background: var(--eap-surface);
    border-bottom: 1px solid var(--eap-border);
  }
}
</style>
