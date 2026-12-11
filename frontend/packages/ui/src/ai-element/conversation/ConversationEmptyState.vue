<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    title?: string;
    description?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    title: "开始对话",
    description: "输入任务要求，提交后在这里查看执行进展。",
  },
);
</script>

<template>
  <div :class="cn('ai-conversation-empty', props.class)">
    <slot name="icon" />
    <h3 class="ai-conv-empty-title">{{ title }}</h3>
    <p class="ai-conv-empty-desc">{{ description }}</p>
    <slot />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-conversation-empty {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
    align-items: center;
    justify-content: center;
    padding: 32px 24px;
    text-align: center;
  }

  .ai-conv-empty-title {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    color: var(--eap-text);
  }

  .ai-conv-empty-desc {
    margin: 0;
    font-size: 13px;
    color: var(--eap-muted);
  }
}
</style>
