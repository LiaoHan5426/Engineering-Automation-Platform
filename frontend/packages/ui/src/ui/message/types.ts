export type MessageType = "info" | "success" | "warning" | "error";

export interface MessageItem {
  id: number;
  message: string;
  type: MessageType;
  showClose: boolean;
  plain: boolean;
  onClose: (id: number) => void;
}
