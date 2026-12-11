import { createVNode, reactive, render } from "vue";
import NotificationHost from "./NotificationHost.vue";
import type { NotificationType, NotificationPosition, NotificationItem } from "./types";

export type { NotificationPosition, NotificationType };

export interface NotificationConfig {
  title: string;
  message?: string;
  type?: NotificationType;
  position?: NotificationPosition;
  duration?: number;
  showClose?: boolean;
  onClick?: () => void;
  onClose?: () => void;
}

export interface NotificationHandle {
  close: () => void;
}

const state = reactive<{ items: NotificationItem[] }>({ items: [] });
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const callbacks = new Map<number, (() => void) | undefined>();
let hostEl: HTMLElement | null = null;
let seed = 1;

function ensureHost() {
  if (typeof document === "undefined") return;
  if (!hostEl) {
    hostEl = document.createElement("div");
    hostEl.className = "ui-notification-portal";
    document.body.appendChild(hostEl);
  }
  render(createVNode(NotificationHost, { items: state.items }), hostEl);
}

function closeById(id: number) {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  const idx = state.items.findIndex((item) => item.id === id);
  if (idx !== -1) {
    state.items.splice(idx, 1);
    const cb = callbacks.get(id);
    callbacks.delete(id);
    cb?.();
  }
  if (state.items.length === 0 && hostEl) {
    render(null, hostEl);
    hostEl.remove();
    hostEl = null;
  } else if (hostEl) {
    ensureHost();
  }
}

function openNotification(config: NotificationConfig | string): NotificationHandle {
  const opts: NotificationConfig =
    typeof config === "string" ? { title: "通知", message: config } : config;
  const id = seed++;
  const duration = opts.duration ?? 4500;
  callbacks.set(id, opts.onClose);

  state.items.push({
    id,
    title: opts.title,
    message: opts.message ?? "",
    type: opts.type,
    position: opts.position ?? "top-right",
    showClose: opts.showClose ?? true,
    onClose: closeById,
    onClick: opts.onClick,
  });
  ensureHost();

  if (duration > 0) {
    timers.set(
      id,
      setTimeout(() => {
        closeById(id);
      }, duration),
    );
  }
  return { close: () => closeById(id) };
}

function createTyped(type: NotificationType) {
  return (config: Omit<NotificationConfig, "type"> | string) =>
    openNotification(
      typeof config === "string" ? { title: "通知", message: config, type } : { ...config, type },
    );
}

export const Notification = Object.assign(openNotification, {
  info: createTyped("info"),
  success: createTyped("success"),
  warning: createTyped("warning"),
  error: createTyped("error"),
  closeAll: () => {
    // Snapshot preserves newly opened items from onClose callbacks.
    state.items.slice().forEach((item) => closeById(item.id));
  },
});
