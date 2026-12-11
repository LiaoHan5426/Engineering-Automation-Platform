export type FeedbackTone = "info" | "success" | "warning" | "error" | "neutral";

export interface FeedbackOptions {
  description?: string;
  /** Milliseconds before auto-dismiss. Omit for the shared default. */
  duration?: number;
  id?: number | string;
}

export interface NotificationAction {
  label: string;
  onClick: (event: MouseEvent) => void;
}

export interface NotificationOptions {
  title: string;
  body?: string;
  tone?: FeedbackTone;
  actions?: NotificationAction[];
  /** Persistent by default; pass a finite duration to auto-dismiss. */
  duration?: number;
}

export const DEFAULT_TOAST_DURATION = 4000;
export const DEFAULT_NOTIFICATION_DURATION = 10_000;
