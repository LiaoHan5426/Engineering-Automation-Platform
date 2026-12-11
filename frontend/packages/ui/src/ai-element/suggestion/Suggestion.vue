<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{
  suggestion: string;
  class?: HTMLAttributes["class"];
}>();
const emit = defineEmits<{ click: [suggestion: string] }>();
</script>

<template>
  <button
    type="button"
    :class="cn('ai-suggestion', props.class)"
    @click="emit('click', suggestion)"
  >
    <slot>{{ suggestion }}</slot>
  </button>
</template>

<style scoped lang="scss">
@layer components {
  .ai-suggestion {
    padding: 5px 10px;
    font-size: 12px;
    color: var(--eap-text);
    cursor: pointer;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 999px;
  }

  .ai-suggestion:hover {
    color: var(--eap-accent);
    border-color: var(--eap-accent);
  }
}
</style>
