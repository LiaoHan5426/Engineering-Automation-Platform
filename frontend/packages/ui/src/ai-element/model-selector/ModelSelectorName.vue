<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <span :class="cn('ai-ms-name', props.class)">
    <slot />
  </span>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ms-name {
    font-size: 12.5px;
    font-weight: 600;
  }
}
</style>
