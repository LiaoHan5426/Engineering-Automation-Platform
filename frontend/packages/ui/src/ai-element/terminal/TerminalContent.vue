<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <pre :class="cn('ai-terminal-content', props.class)"><code><slot /></code></pre>
</template>

<style scoped lang="scss">
@layer components {
  .ai-terminal-content {
    max-height: 220px;
    padding: 10px 12px;
    margin: 0;
    overflow: auto;
    line-height: 1.5;
    color: var(--eap-text);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
}
</style>
