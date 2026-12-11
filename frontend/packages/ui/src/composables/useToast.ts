import { toast } from "vue-sonner";
import { DEFAULT_TOAST_DURATION } from "./feedback";
import type { FeedbackOptions, FeedbackTone } from "./feedback";

function show(tone: FeedbackTone, message: string, options: FeedbackOptions = {}) {
  const data = {
    description: options.description,
    duration: options.duration ?? DEFAULT_TOAST_DURATION,
    id: options.id,
  };
  switch (tone) {
    case "success":
      return toast.success(message, data);
    case "info":
      return toast.info(message, data);
    case "warning":
      return toast.warning(message, data);
    case "error":
      return toast.error(message, data);
    default:
      return toast(message, data);
  }
}

/**
 * Imperative toast API backed by Sonner (vue-sonner). Business code should
 * use this instead of importing `vue-sonner` directly, so tone/duration
 * defaults stay in one place. Requires a `<Sonner />` host in the app root.
 */
export function useToast() {
  return {
    show,
    success: (message: string, options?: FeedbackOptions) => show("success", message, options),
    info: (message: string, options?: FeedbackOptions) => show("info", message, options),
    warning: (message: string, options?: FeedbackOptions) => show("warning", message, options),
    error: (message: string, options?: FeedbackOptions) => show("error", message, options),
    neutral: (message: string, options?: FeedbackOptions) => show("neutral", message, options),
    dismiss: (id?: number | string) => toast.dismiss(id),
  };
}

export type UseToast = ReturnType<typeof useToast>;
