export type NotificationType = "info" | "success" | "warning" | "error";
export type NotificationPosition = "top-right" | "top-left" | "bottom-right" | "bottom-left";

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type?: NotificationType;
  position: NotificationPosition;
  showClose: boolean;
  onClose: (id: number) => void;
  onClick?: () => void;
}
