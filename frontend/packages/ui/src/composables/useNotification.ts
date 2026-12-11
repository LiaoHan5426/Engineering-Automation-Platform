import { toast } from "vue-sonner";
import { DEFAULT_NOTIFICATION_DURATION } from "./feedback";
import type { NotificationOptions } from "./feedback";

function notify(options: NotificationOptions) {
  const [primary, secondary] = options.actions ?? [];
  const data = {
    description: options.body,
    duration: options.duration ?? DEFAULT_NOTIFICATION_DURATION,
    action: primary,
    cancel: secondary,
  };
  let id: string | number;
  switch (options.tone) {
    case "success":
      id = toast.success(options.title, data);
      break;
    case "warning":
      id = toast.warning(options.title, data);
      break;
    case "error":
      id = toast.error(options.title, data);
      break;
    case "info":
      id = toast.info(options.title, data);
      break;
    default:
      id = toast(options.title, data);
  }
  return {
    id,
    dismiss: () => toast.dismiss(id),
  };
}

/**
 * Title + body + actions notifications, rendered through the Sonner host.
 * The first action becomes the primary action button, the second (if any)
 * the cancel button, mirroring Sonner's action/cancel slots. Requires a
 * `<Sonner />` host in the app root.
 */
export function useNotification() {
  return {
    notify,
    dismiss: (id?: number | string) => toast.dismiss(id),
  };
}

export type UseNotification = ReturnType<typeof useNotification>;
