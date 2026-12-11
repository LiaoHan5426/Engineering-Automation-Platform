<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <section :class="cn('ai-queue', props.class)" aria-label="任务队列">
    <slot />
  </section>
</template>

<style scoped lang="scss">
@layer components {
  .ai-queue {
    display: grid;
    gap: 6px;
    padding: 10px 12px;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }
}
</style>
