<script setup lang="ts">
import Badge from "../../ui/badge/Badge.vue";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../ui/collapsible";

withDefaults(
  defineProps<{
    name: string;
    status?: "running" | "completed" | "failed";
    defaultOpen?: boolean;
  }>(),
  {
    status: "completed",
    defaultOpen: false,
  },
);
</script>

<template>
  <Collapsible :default-open="defaultOpen" class="ai-subagent">
    <CollapsibleTrigger class="ai-subagent-head">
      <strong>{{ name }}</strong>
      <Badge :tone="status === 'failed' ? 'danger' : 'accent'">
        {{ status === "running" ? "运行中" : status === "failed" ? "失败" : "已完成" }}
      </Badge>
    </CollapsibleTrigger>
    <CollapsibleContent class="ai-subagent-body">
      <slot />
    </CollapsibleContent>
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-subagent {
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }

  .ai-subagent-head {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 8px 12px;
    font-size: 12.5px;
    color: var(--eap-text);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;
  }

  .ai-subagent-body {
    padding: 0 12px 10px;
    font-size: 12px;
    color: var(--eap-muted);
  }
}
</style>
