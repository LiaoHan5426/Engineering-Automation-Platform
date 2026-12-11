<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    label: string;
    description?: string;
    status?: "complete" | "active" | "pending";
    class?: HTMLAttributes["class"];
  }>(),
  {
    description: "",
    status: "complete",
  },
);
</script>

<template>
  <div :class="cn('ai-cot-step', `status-${status}`, props.class)">
    <span class="ai-cot-step-marker" aria-hidden="true">
      {{ status === "complete" ? "✓" : status === "active" ? "●" : "○" }}
    </span>
    <div class="ai-cot-step-body">
      <div class="ai-cot-step-label">{{ label }}</div>
      <div v-if="description" class="ai-cot-step-desc">{{ description }}</div>
      <slot />
    </div>
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-cot-step {
    display: flex;
    gap: 8px;
    align-items: flex-start;
  }

  .ai-cot-step-marker {
    display: inline-grid;
    flex-shrink: 0;
    place-items: center;
    width: 18px;
    height: 18px;
    font-size: 10px;
    background: var(--eap-bg);
    border: 1px solid var(--eap-border);
    border-radius: 999px;
  }

  .ai-cot-step.status-complete .ai-cot-step-marker {
    color: var(--eap-success);
  }

  .ai-cot-step.status-active .ai-cot-step-marker {
    color: var(--eap-accent);
    border-color: var(--eap-accent);
  }

  .ai-cot-step-body {
    flex: 1;
    min-width: 0;
  }

  .ai-cot-step-label {
    font-size: 12.5px;
    font-weight: 500;
  }

  .ai-cot-step-desc {
    margin-top: 2px;
    font-size: 12px;
    color: var(--eap-muted);
  }
}
</style>
