import { readonly, ref } from "vue";
import type { FeedbackTone } from "./feedback";

export interface InlineMessage {
  id: number;
  tone: FeedbackTone;
  title?: string;
  body: string;
}

let nextId = 1;

/**
 * Page-level inline message state, meant to be bound to an `Alert`:
 * `show`/`success`/... replace the current message, `clear` dismisses it.
 * For transient global feedback use `useToast` instead.
 */
export function useMessage() {
  const message = ref<InlineMessage | null>(null);

  function show(body: string, tone: FeedbackTone = "info", title?: string) {
    message.value = { id: nextId++, tone, title, body };
    return message.value.id;
  }

  function clear(id?: number) {
    if (id === undefined || message.value?.id === id) message.value = null;
  }

  return {
    message: readonly(message),
    show,
    info: (body: string, title?: string) => show(body, "info", title),
    success: (body: string, title?: string) => show(body, "success", title),
    warning: (body: string, title?: string) => show(body, "warning", title),
    error: (body: string, title?: string) => show(body, "error", title),
    clear,
  };
}

export type UseMessage = ReturnType<typeof useMessage>;
