import { createVNode, reactive, render } from "vue";
import MessageHost from "./MessageHost.vue";
import type { MessageType, MessageItem } from "./types";

export type { MessageType };

export interface MessageOptions {
  message: string;
  type?: MessageType;
  duration?: number;
  showClose?: boolean;
  plain?: boolean;
  onClose?: () => void;
}

export interface MessageHandle {
  close: () => void;
}

const state = reactive<{ items: MessageItem[] }>({ items: [] });
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const callbacks = new Map<number, (() => void) | undefined>();
let hostEl: HTMLElement | null = null;
let seed = 1;

function ensureHost() {
  if (typeof document === "undefined") return;
  if (!hostEl) {
    hostEl = document.createElement("div");
    hostEl.className = "ui-message-portal";
    document.body.appendChild(hostEl);
  }
  render(createVNode(MessageHost, { items: state.items }), hostEl);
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

function openMessage(input: string | MessageOptions): MessageHandle {
  const opts: MessageOptions = typeof input === "string" ? { message: input } : input;
  const id = seed++;
  const duration = opts.duration ?? 3000;
  callbacks.set(id, opts.onClose);

  state.items.push({
    id,
    message: opts.message,
    type: opts.type ?? "info",
    showClose: opts.showClose ?? false,
    plain: opts.plain ?? false,
    onClose: closeById,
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

function createTyped(type: MessageType) {
  return (input: string | Omit<MessageOptions, "type">) =>
    openMessage(typeof input === "string" ? { message: input, type } : { ...input, type });
}

export const Message = Object.assign(openMessage, {
  info: createTyped("info"),
  success: createTyped("success"),
  warning: createTyped("warning"),
  error: createTyped("error"),
  closeAll: () => {
    // Snapshot preserves newly opened items from onClose callbacks.
    state.items.slice().forEach((item) => closeById(item.id));
  },
});
