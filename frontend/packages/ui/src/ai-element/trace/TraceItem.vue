<script setup lang="ts">
import { ref } from "vue";
import type { HTMLAttributes } from "vue";
import Icon from "../../ui/icon/Icon.vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    type?: string;
    label: string;
    status?: "running" | "success" | "error" | "info";
    timestamp?: string;
    detail?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    type: "event",
    status: "info",
    timestamp: "",
    detail: "",
  },
);

const expanded = ref(false);
</script>

<template>
  <div :class="cn('ai-trace-item', props.class)">
    <button
      type="button"
      class="ai-trace-row"
      :aria-expanded="detail ? expanded : undefined"
      @click="expanded = !expanded"
    >
      <span class="ai-trace-dot" :class="`tone-${status}`" aria-hidden="true" />
      <span class="ai-trace-type">[{{ type }}]</span>
      <span class="ai-trace-label">{{ label }}</span>
      <span v-if="timestamp" class="ai-trace-time">{{ timestamp }}</span>
      <Icon
        v-if="detail"
        icon="lucide:chevron-down"
        class="ai-trace-chevron"
        :class="{ 'is-open': expanded }"
      />
    </button>
    <pre v-if="expanded && detail" class="ai-trace-detail">{{ detail }}</pre>
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-trace-row {
    display: flex;
    gap: 6px;
    align-items: center;
    width: 100%;
    padding: 2px 4px;
    color: var(--eap-text);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;
    border-radius: 4px;
  }

  .ai-trace-row:hover {
    background: var(--eap-surface);
  }

  .ai-trace-dot {
    flex-shrink: 0;
    width: 6px;
    height: 6px;
    background: var(--eap-accent);
    border-radius: 999px;
  }

  .ai-trace-dot.tone-success {
    background: var(--eap-success);
  }

  .ai-trace-dot.tone-error {
    background: var(--eap-danger);
  }

  .ai-trace-type {
    flex-shrink: 0;
    color: var(--eap-accent);
  }

  .ai-trace-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--eap-muted);
    white-space: nowrap;
  }

  .ai-trace-time {
    flex-shrink: 0;
    color: var(--eap-muted);
  }

  .ai-trace-chevron {
    flex-shrink: 0;
    width: 12px;
    height: 12px;
    color: var(--eap-muted);
    transition: transform 0.15s ease;

    &.is-open {
      transform: rotate(180deg);
    }
  }

  .ai-trace-detail {
    padding: 6px 8px;
    margin: 2px 0 4px 12px;
    overflow: auto;
    font-size: 11px;
    color: var(--eap-text);
    white-space: pre-wrap;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 4px;
  }
}
</style>
