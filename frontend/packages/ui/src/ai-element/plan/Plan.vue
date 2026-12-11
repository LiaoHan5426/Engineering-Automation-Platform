<script setup lang="ts">
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../ui/collapsible";
import Icon from "../../ui/icon/Icon.vue";

withDefaults(
  defineProps<{
    title: string;
    description?: string;
    defaultOpen?: boolean;
  }>(),
  {
    description: "",
    defaultOpen: true,
  },
);
</script>

<template>
  <Collapsible :default-open="defaultOpen" class="ai-plan">
    <CollapsibleTrigger class="ai-plan-head">
      <div class="ai-plan-head-text">
        <strong class="ai-plan-title">{{ title }}</strong>
        <p v-if="description" class="ai-plan-desc">{{ description }}</p>
      </div>
      <Icon icon="lucide:chevron-down" class="ai-plan-chevron" />
    </CollapsibleTrigger>
    <CollapsibleContent class="ai-plan-body">
      <slot />
    </CollapsibleContent>
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-plan {
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }

  .ai-plan-head {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 10px 12px;
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;

    &[data-state="open"] .ai-plan-chevron {
      transform: rotate(180deg);
    }
  }

  .ai-plan-head-text {
    flex: 1;
    min-width: 0;
  }

  .ai-plan-chevron {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    color: var(--eap-muted);
    transition: transform 0.15s ease;
  }

  .ai-plan-title {
    font-size: 13px;
    color: var(--eap-text);
  }

  .ai-plan-desc {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--eap-muted);
  }

  .ai-plan-body {
    padding: 0 12px 12px;
    font-size: 12.5px;

    &[data-state="closed"],
    &[hidden] {
      display: none;
      padding: 0;
    }
  }
}
</style>
