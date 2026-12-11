<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{
  text?: string;
  class?: HTMLAttributes["class"];
}>();
</script>

<template>
  <span :class="cn('ai-shimmer', props.class)">
    <slot>{{ props.text }}</slot>
  </span>
</template>

<style scoped lang="scss">
@layer components {
  .ai-shimmer {
    display: inline-block;
    font-size: 13px;
    color: var(--eap-muted);
    animation: ai-pulse 1.5s ease-in-out infinite;
  }

  @keyframes ai-pulse {
    0%,
    100% {
      opacity: 0.45;
    }
    50% {
      opacity: 1;
    }
  }
}
</style>
