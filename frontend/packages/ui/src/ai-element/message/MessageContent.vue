<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <div :class="cn('ai-message-content', props.class)">
    <slot />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-message-content {
    max-width: 100%;
    padding: 10px 14px;
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--eap-text);
    overflow-wrap: anywhere;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 10px;
  }
}
</style>
