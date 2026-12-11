<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{
  text?: string;
  class?: HTMLAttributes["class"];
}>();
</script>

<template>
  <div :class="cn('ai-message-response', props.class)">
    <slot>{{ props.text }}</slot>
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-message-response {
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--eap-text);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
}
</style>
