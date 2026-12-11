<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <div :class="cn('ai-prompt-tools', props.class)">
    <slot />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-prompt-tools {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
}
</style>
