<script setup lang="ts">
import { computed, inject } from "vue";
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";
import { fileTreeKey } from "./context";

const props = defineProps<{
  name: string;
  path: string;
  class?: HTMLAttributes["class"];
}>();

const ctx = inject(fileTreeKey, null);
const isSelected = computed(() => ctx?.selectedPath.value === props.path);
</script>

<template>
  <button
    type="button"
    role="treeitem"
    :aria-selected="isSelected"
    :class="cn('ai-ft-file', isSelected && 'active', props.class)"
    @click="ctx?.select(path)"
  >
    <span class="ai-ft-glyph" aria-hidden="true">·</span>
    <span class="ai-ft-name">{{ name }}</span>
  </button>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ft-file {
    display: flex;
    gap: 6px;
    align-items: center;
    width: 100%;
    padding: 4px 6px;
    color: var(--eap-text);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;
    border-radius: 5px;
  }

  .ai-ft-file:hover {
    background: var(--eap-bg);
  }

  .ai-ft-file.active {
    font-weight: 600;
    color: var(--eap-accent);
    background: var(--eap-blue-soft);
  }

  .ai-ft-glyph {
    flex-shrink: 0;
    width: 10px;
    color: var(--eap-muted);
  }

  .ai-ft-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
