import { createVNode, render } from "vue";
import MessageBoxModal from "./MessageBoxModal.vue";
import type { MessageBoxType } from "./types";

export type { MessageBoxType };

export interface MessageBoxOptions {
  title?: string;
  message?: string;
  type?: MessageBoxType;
  showCancelButton?: boolean;
  showInput?: boolean;
  inputValue?: string;
  inputPlaceholder?: string;
  inputPattern?: RegExp;
  inputErrorMessage?: string;
  inputValidator?: (value: string) => boolean | string;
  confirmButtonText?: string;
  cancelButtonText?: string;
  danger?: boolean;
}

export interface MessageBoxPromptResult {
  value: string;
}

function openBox<T = void>(
  options: MessageBoxOptions,
  mapResult: (value: string) => T,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("unavailable"));
      return;
    }
    const container = document.createElement("div");
    document.body.appendChild(container);

    const cleanup = () => {
      render(null, container);
      container.remove();
    };

    const mount = (open: boolean) => {
      render(
        createVNode(MessageBoxModal, {
          ...options,
          open,
          onConfirm: (value: string) => {
            mount(false);
            setTimeout(cleanup, 0);
            resolve(mapResult(value));
          },
          onCancel: (reason: "cancel" | "close") => {
            mount(false);
            setTimeout(cleanup, 0);
            reject(reason);
          },
        }),
        container,
      );
    };

    mount(true);
  });
}

export const MessageBox = {
  alert(message: string, title = "提示", options: MessageBoxOptions = {}): Promise<void> {
    return openBox({ ...options, title, message, showCancelButton: false }, () => undefined);
  },
  confirm(message: string, title = "确认操作", options: MessageBoxOptions = {}): Promise<void> {
    return openBox(
      { type: "warning", ...options, title, message, showCancelButton: true },
      () => undefined,
    );
  },
  prompt(
    message: string,
    title = "输入信息",
    options: MessageBoxOptions = {},
  ): Promise<MessageBoxPromptResult> {
    return openBox(
      { ...options, title, message, showCancelButton: true, showInput: true },
      (value) => ({ value }),
    );
  },
};
