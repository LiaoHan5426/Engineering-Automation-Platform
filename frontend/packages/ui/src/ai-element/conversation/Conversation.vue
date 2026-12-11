<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <div :class="cn('ai-conversation', props.class)" role="log" aria-live="polite">
    <slot />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-conversation {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
  }
}
</style>
