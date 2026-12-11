<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <div :class="cn('ai-ms-list', props.class)" role="listbox">
    <slot />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ms-list {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
}
</style>
