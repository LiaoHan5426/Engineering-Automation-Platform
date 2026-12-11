<script setup lang="ts">
import { CollapsibleTrigger } from "../../ui/collapsible";
import Icon from "../../ui/icon/Icon.vue";

defineProps<{ count?: number }>();
</script>

<template>
  <CollapsibleTrigger class="ai-sources-trigger">
    <Icon icon="lucide:book-open" class="ai-sources-icon" />
    <span><slot>参考来源（{{ count ?? 0 }}）</slot></span>
    <Icon icon="lucide:chevron-down" class="ai-sources-chevron" />
  </CollapsibleTrigger>
</template>

<style scoped lang="scss">
@layer components {
  .ai-sources-trigger {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    padding: 4px 8px;
    font-size: 12px;
    font-weight: 500;
    color: var(--eap-accent);
    cursor: pointer;
    background: var(--eap-blue-soft);
    border: 0;
    border-radius: 6px;

    &[data-state="open"] .ai-sources-chevron {
      transform: rotate(180deg);
    }
  }

  .ai-sources-icon,
  .ai-sources-chevron {
    flex-shrink: 0;
    width: 13px;
    height: 13px;
    transition: transform 0.15s ease;
  }
}
</style>
