<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import Badge from "../../ui/badge/Badge.vue";
import { CollapsibleTrigger } from "../../ui/collapsible";
import Icon from "../../ui/icon/Icon.vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    title: string;
    type?: string;
    state?: "input-streaming" | "input-available" | "output-available" | "output-error";
    class?: HTMLAttributes["class"];
  }>(),
  {
    type: "",
    state: "output-available",
  },
);

const stateLabel = (s: string) =>
  s === "output-error"
    ? "失败"
    : s === "output-available"
      ? "完成"
      : s === "input-available"
        ? "执行中"
        : "准备中";
</script>

<template>
  <CollapsibleTrigger :class="cn('ai-tool-header', props.class)">
    <span class="ai-tool-title">{{ title }}</span>
    <span v-if="type" class="ai-tool-type">{{ type }}</span>
    <Badge :tone="state === 'output-error' ? 'danger' : 'accent'">{{ stateLabel(state) }}</Badge>
    <Icon icon="lucide:chevron-down" class="ai-tool-chevron" />
  </CollapsibleTrigger>
</template>

<style scoped lang="scss">
@layer components {
  .ai-tool-header {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    padding: 8px 12px;
    font-size: 12.5px;
    color: var(--eap-text);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;

    &[data-state="open"] .ai-tool-chevron {
      transform: rotate(180deg);
    }
  }

  .ai-tool-chevron {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    color: var(--eap-muted);
    transition: transform 0.15s ease;
  }

  .ai-tool-title {
    font-weight: 600;
  }

  .ai-tool-type {
    margin-right: auto;
    font-family: ui-monospace, monospace;
    font-size: 11px;
    color: var(--eap-muted);
  }
}
</style>
