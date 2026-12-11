<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
const emit = defineEmits<{ submit: [] }>();
</script>

<template>
  <form :class="cn('ai-prompt-input', props.class)" @submit.prevent="emit('submit')">
    <slot />
  </form>
</template>

<style scoped lang="scss">
@layer components {
  .ai-prompt-input {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    background: var(--eap-bg);
    border: 1px solid var(--eap-border);
    border-radius: 12px;
  }
}
</style>
