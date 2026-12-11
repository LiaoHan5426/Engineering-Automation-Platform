<script setup lang="ts">
import { CollapsibleContent } from "../../ui/collapsible";
</script>

<template>
  <CollapsibleContent class="ai-task-content">
    <slot />
  </CollapsibleContent>
</template>

<style scoped lang="scss">
@layer components {
  .ai-task-content {
    display: grid;
    gap: 4px;
    padding: 0 12px 10px;
  }
}
</style>
