<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../ui/collapsible";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    name: string;
    path?: string;
    defaultOpen?: boolean;
    class?: HTMLAttributes["class"];
  }>(),
  {
    path: "",
    defaultOpen: true,
  },
);
</script>

<template>
  <Collapsible
    v-slot="{ open }"
    :default-open="defaultOpen"
    :class="cn('ai-ft-folder', props.class)"
  >
    <CollapsibleTrigger class="ai-ft-node" role="treeitem" :aria-expanded="open">
      <span class="ai-ft-glyph" aria-hidden="true">{{ open ? "⌄" : "›" }}</span>
      <span class="ai-ft-name">{{ name }}</span>
    </CollapsibleTrigger>
    <CollapsibleContent class="ai-ft-children">
      <slot />
    </CollapsibleContent>
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ft-node {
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

  .ai-ft-node:hover {
    background: var(--eap-bg);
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

  .ai-ft-children {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-left: 12px;
    margin-left: 5px;
    border-left: 1px dashed var(--eap-border);
  }
}
</style>
