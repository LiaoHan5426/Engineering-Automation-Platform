<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { CollapsibleTrigger } from "../../ui/collapsible";
import Icon from "../../ui/icon/Icon.vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <CollapsibleTrigger :class="cn('ai-cot-header', props.class)">
    <span class="ai-cot-title"><slot>推理过程</slot></span>
    <Icon icon="lucide:chevron-down" class="ai-cot-chevron" />
  </CollapsibleTrigger>
</template>

<style scoped lang="scss">
@layer components {
  .ai-cot-header {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 8px 12px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--eap-text);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;

    &[data-state="open"] .ai-cot-chevron {
      transform: rotate(180deg);
    }
  }

  .ai-cot-title {
    flex: 1;
  }

  .ai-cot-chevron {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    color: var(--eap-muted);
    transition: transform 0.15s ease;
  }
}
</style>
