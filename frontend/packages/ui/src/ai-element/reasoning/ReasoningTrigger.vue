<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { computed, inject } from "vue";
import { CollapsibleTrigger } from "../../ui/collapsible";
import Icon from "../../ui/icon/Icon.vue";
import { cn } from "../../lib/utils";
import { REASONING_CONTEXT_KEY } from "./context";

const props = withDefaults(
  defineProps<{
    isStreaming?: boolean;
    duration?: number;
    class?: HTMLAttributes["class"];
  }>(),
  {
    isStreaming: undefined,
    duration: undefined,
  },
);

const ctx = inject(REASONING_CONTEXT_KEY, null);
const resolvedStreaming = computed(() => props.isStreaming ?? ctx?.isStreaming.value ?? false);
const resolvedDuration = computed(() => props.duration ?? ctx?.duration.value);
</script>

<template>
  <CollapsibleTrigger :class="cn('ai-reasoning-trigger', props.class)">
    <Icon icon="lucide:sparkles" class="ai-reasoning-icon" />
    <span class="ai-reasoning-label">
      <slot>
        {{
          resolvedStreaming
            ? "正在推理…"
            : resolvedDuration !== undefined
              ? `思考完成（${resolvedDuration}s）`
              : "查看推理过程"
        }}
      </slot>
    </span>
    <Icon icon="lucide:chevron-down" class="ai-reasoning-chevron" />
  </CollapsibleTrigger>
</template>

<style scoped lang="scss">
@layer components {
  .ai-reasoning-trigger {
    display: flex;
    gap: 6px;
    align-items: center;
    width: 100%;
    padding: 7px 10px;
    font-size: 12px;
    font-weight: 500;
    color: var(--eap-muted);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;

    &[data-state="open"] .ai-reasoning-chevron {
      transform: rotate(180deg);
    }
  }

  .ai-reasoning-icon,
  .ai-reasoning-chevron {
    flex-shrink: 0;
    width: 13px;
    height: 13px;
    transition: transform 0.15s ease;
  }

  .ai-reasoning-label {
    flex: 1;
  }
}
</style>
