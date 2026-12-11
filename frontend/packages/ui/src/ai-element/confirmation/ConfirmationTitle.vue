<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <div :class="cn('ai-confirmation-title', props.class)">
    <slot />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-confirmation-title {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    font-weight: 600;
    color: var(--eap-text);
  }
}
</style>
