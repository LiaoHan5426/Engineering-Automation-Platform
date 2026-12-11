<script setup lang="ts">
import Icon from "../icon/Icon.vue";

import type { MessageType, MessageItem } from "./types";
export type { MessageType, MessageItem } from "./types";

defineProps<{
  items: MessageItem[];
}>();

const iconMap: Record<MessageType, string> = {
  info: "lucide:info",
  success: "lucide:check-circle-2",
  warning: "lucide:alert-triangle",
  error: "lucide:x-circle",
};
</script>

<template>
  <div class="ui-message-container" aria-live="polite">
    <TransitionGroup name="ui-message-fade">
      <div
        v-for="item in items"
        :key="item.id"
        role="alert"
        :data-type="item.type"
        :data-plain="item.plain ? '' : undefined"
        class="ui-message-item"
      >
        <Icon :icon="iconMap[item.type]" class="ui-message-icon" />
        <span class="ui-message-text">{{ item.message }}</span>
        <button
          v-if="item.showClose"
          type="button"
          class="ui-message-close"
          aria-label="关闭消息"
          @click="item.onClose(item.id)"
        >
          <Icon icon="lucide:x" class="ui-message-close-icon" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped lang="scss">
.ui-message-container {
  position: fixed;
  top: 20px;
  left: 50%;
  z-index: 2100;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  pointer-events: none;
  transform: translateX(-50%);
}

.ui-message-item {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  min-width: 240px;
  max-width: min(480px, calc(100vw - 32px));
  padding: 10px 14px;
  font-size: 13px;
  line-height: 1.4;
  color: var(--eap-text);
  pointer-events: auto;
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: var(--eap-radius);
  box-shadow: var(--eap-shadow-md);

  &[data-type="info"] {
    .ui-message-icon {
      color: var(--eap-accent);
    }
    &:not([data-plain]) {
      background: var(--eap-action-hover);
      border-color: var(--eap-accent-border);
    }
  }
  &[data-type="success"] {
    .ui-message-icon {
      color: var(--eap-success);
    }
    &:not([data-plain]) {
      background: var(--eap-success-soft);
      border-color: var(--eap-success-border);
    }
  }
  &[data-type="warning"] {
    .ui-message-icon {
      color: var(--eap-warning);
    }
    &:not([data-plain]) {
      background: var(--eap-warning-soft);
      border-color: var(--eap-warning-border);
    }
  }
  &[data-type="error"] {
    .ui-message-icon {
      color: var(--eap-danger);
    }
    &:not([data-plain]) {
      background: var(--eap-danger-soft);
      border-color: var(--eap-danger-border);
    }
  }
}

.ui-message-icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
}

.ui-message-text {
  flex: 1;
  overflow-wrap: anywhere;
}

.ui-message-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
  color: var(--eap-muted);
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 4px;

  &:hover {
    color: var(--eap-text);
  }
}

.ui-message-close-icon {
  width: 14px;
  height: 14px;
}

.ui-message-fade-enter-active,
.ui-message-fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.ui-message-fade-enter-from,
.ui-message-fade-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
