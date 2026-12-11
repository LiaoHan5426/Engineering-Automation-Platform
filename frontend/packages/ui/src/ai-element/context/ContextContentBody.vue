<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <dl :class="cn('ai-ctx-body', props.class)">
    <slot />
  </dl>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ctx-body {
    display: grid;
    gap: 5px;
    margin: 0;
  }
}
</style>
