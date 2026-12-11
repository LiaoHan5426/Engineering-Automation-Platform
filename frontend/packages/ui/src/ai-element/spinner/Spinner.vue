<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    size?: "sm" | "md";
    label?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    size: "sm",
    label: "加载中",
  },
);
</script>

<template>
  <span :class="cn('ai-spinner', `size-${size}`, props.class)" role="status" :aria-label="label" />
</template>

<style scoped lang="scss">
@layer components {
  .ai-spinner {
    display: inline-block;
    border: 2px solid var(--eap-border);
    border-top-color: var(--eap-accent);
    border-radius: 999px;
    animation: ai-spin 0.7s linear infinite;
  }

  .size-sm {
    width: 14px;
    height: 14px;
  }

  .size-md {
    width: 20px;
    height: 20px;
  }

  @keyframes ai-spin {
    to {
      transform: rotate(360deg);
    }
  }
}
</style>
