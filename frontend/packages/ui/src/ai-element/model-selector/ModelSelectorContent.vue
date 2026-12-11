<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { PopoverContent } from "../../ui/popover";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <PopoverContent side="top" align="start" :class="cn('ai-ms-content', props.class)">
    <slot />
  </PopoverContent>
</template>

<style scoped lang="scss">
:global(.ai-ms-content) {
  min-width: 260px;
  padding: 6px;
}
</style>
