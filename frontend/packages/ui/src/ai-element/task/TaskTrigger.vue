<script setup lang="ts">
import { CollapsibleTrigger } from "../../ui/collapsible";

defineProps<{ title: string }>();
</script>

<template>
  <CollapsibleTrigger class="ai-task-trigger">
    <span>{{ title }}</span>
  </CollapsibleTrigger>
</template>

<style scoped lang="scss">
@layer components {
  .ai-task-trigger {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 8px 12px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--eap-text);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;
  }
}
</style>
