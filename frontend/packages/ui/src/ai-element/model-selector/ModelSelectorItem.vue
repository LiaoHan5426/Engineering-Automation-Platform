<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    selected?: boolean;
    class?: HTMLAttributes["class"];
  }>(),
  {
    selected: false,
  },
);

const emit = defineEmits<{ select: [] }>();
</script>

<template>
  <button
    type="button"
    role="option"
    :aria-selected="selected"
    :class="cn('ai-ms-item', selected && 'active', props.class)"
    @click="emit('select')"
  >
    <slot />
  </button>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ms-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: 7px 9px;
    color: var(--eap-text);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
  }

  .ai-ms-item:hover {
    background: var(--eap-bg);
  }

  .ai-ms-item.active {
    background: var(--eap-blue-soft);
    border-color: var(--eap-accent);
  }
}
</style>
