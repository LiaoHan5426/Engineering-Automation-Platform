<script setup lang="ts">
import { CollapsibleContent } from "../../ui/collapsible";
</script>

<template>
  <CollapsibleContent class="ai-sources-content">
    <slot />
  </CollapsibleContent>
</template>

<style scoped lang="scss">
@layer components {
  .ai-sources-content {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--eap-muted);
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 6px;

    &[data-state="closed"],
    &[hidden] {
      display: none;
    }
  }
}
</style>
