<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { PopoverContent } from "../../ui/popover";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <PopoverContent side="top" align="start" :class="cn('ai-ctx-content', props.class)">
    <slot />
  </PopoverContent>
</template>

<style scoped lang="scss">
:global(.ai-ctx-content) {
  display: grid;
  gap: 8px;
  min-width: 250px;
  font-size: 12px;
}
</style>
