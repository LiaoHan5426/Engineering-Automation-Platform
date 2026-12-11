<script setup lang="ts">
import Icon from "../icon/Icon.vue";

import type { NotificationType, NotificationPosition, NotificationItem } from "./types";
export type { NotificationType, NotificationPosition, NotificationItem } from "./types";

defineProps<{
  items: NotificationItem[];
}>();

const positions: NotificationPosition[] = ["top-right", "top-left", "bottom-right", "bottom-left"];

const iconMap: Record<NotificationType, string> = {
  info: "lucide:info",
  success: "lucide:check-circle-2",
  warning: "lucide:alert-triangle",
  error: "lucide:x-circle",
};
</script>

<template>
  <template v-for="pos in positions" :key="pos">
    <div
      v-if="items.some((i) => i.position === pos)"
      class="ui-notification-container"
      :data-position="pos"
      aria-live="polite"
    >
      <TransitionGroup name="ui-notification-fade">
        <div
          v-for="item in items.filter((i) => i.position === pos)"
          :key="item.id"
          role="alert"
          :data-type="item.type"
          class="ui-notification-card"
          @click="item.onClick?.()"
        >
          <Icon v-if="item.type" :icon="iconMap[item.type]" class="ui-notification-icon" />
          <div class="ui-notification-body">
            <div class="ui-notification-head">
              <strong class="ui-notification-title">{{ item.title }}</strong>
              <button
                v-if="item.showClose"
                type="button"
                class="ui-notification-close"
                aria-label="关闭通知"
                @click.stop="item.onClose(item.id)"
              >
                <Icon icon="lucide:x" class="ui-notification-close-icon" />
              </button>
            </div>
            <p v-if="item.message" class="ui-notification-message">{{ item.message }}</p>
          </div>
        </div>
      </TransitionGroup>
    </div>
  </template>
</template>

<style scoped lang="scss">
.ui-notification-container {
  position: fixed;
  z-index: 2100;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 330px;
  max-width: calc(100vw - 32px);
  pointer-events: none;

  &[data-position="top-right"] {
    top: 20px;
    right: 20px;
  }
  &[data-position="top-left"] {
    top: 20px;
    left: 20px;
  }
  &[data-position="bottom-right"] {
    right: 20px;
    bottom: 20px;
  }
  &[data-position="bottom-left"] {
    bottom: 20px;
    left: 20px;
  }
}

.ui-notification-card {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  pointer-events: auto;
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: var(--eap-radius);
  box-shadow: var(--eap-shadow-md);

  &[data-type="info"] .ui-notification-icon {
    color: var(--eap-accent);
  }
  &[data-type="success"] .ui-notification-icon {
    color: var(--eap-success);
  }
  &[data-type="warning"] .ui-notification-icon {
    color: var(--eap-warning);
  }
  &[data-type="error"] .ui-notification-icon {
    color: var(--eap-danger);
  }
}

.ui-notification-icon {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  margin-top: 1px;
}

.ui-notification-body {
  flex: 1;
  min-width: 0;
}

.ui-notification-head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.ui-notification-title {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--eap-text);
}

.ui-notification-message {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--eap-muted);
  overflow-wrap: anywhere;
}

.ui-notification-close {
  display: inline-flex;
  flex-shrink: 0;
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

.ui-notification-close-icon {
  width: 14px;
  height: 14px;
}

.ui-notification-fade-enter-active,
.ui-notification-fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.ui-notification-fade-enter-from,
.ui-notification-fade-leave-to {
  opacity: 0;
  transform: translateX(16px);
}
</style>
