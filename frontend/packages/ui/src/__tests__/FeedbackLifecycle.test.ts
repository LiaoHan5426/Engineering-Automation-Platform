import "../env.d.ts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import { Message } from "../ui/message";
import { MessageBox } from "../ui/message-box";
import { Notification } from "../ui/notification";

afterEach(() => {
  Message.closeAll();
  Notification.closeAll();
  vi.unstubAllGlobals();
});

describe("feedback lifecycle contracts", () => {
  it("rejects unavailable MessageBox with an actionable Error without a DOM", async () => {
    vi.stubGlobal("document", undefined);
    const result = MessageBox.alert("hello").catch((reason: unknown) => reason);
    expect(await result).toBeInstanceOf(Error);
    expect(await result).toHaveProperty("message", "unavailable");
  });

  it("preserves the existing cancel reason for MessageBox consumers", async () => {
    const result = MessageBox.confirm("cancel me").catch((reason: unknown) => reason);
    await flushPromises();
    const cancel = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "取消",
    );
    expect(cancel).toBeDefined();
    cancel?.click();
    expect(await result).toBe("cancel");
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it.each([
    { name: "Message", api: Message, portal: ".ui-message-portal" },
    { name: "Notification", api: Notification, portal: ".ui-notification-portal" },
  ])(
    "$name closes every initial item exactly once even with reentrant callbacks",
    async ({ api, portal }) => {
      const callbacks = [
        vi.fn<() => void>(() => api("created during close")),
        vi.fn<() => void>(),
        vi.fn<() => void>(),
      ];
      const handles = callbacks.map((onClose) =>
        api({ message: "hello", title: "hello", duration: 0, onClose }),
      );
      await nextTick();
      api.closeAll();
      callbacks.forEach((callback) => expect(callback).toHaveBeenCalledTimes(1));
      handles.forEach((handle) => handle.close());
      callbacks.forEach((callback) => expect(callback).toHaveBeenCalledTimes(1));
      expect(document.querySelector(portal)).not.toBeNull();
      api.closeAll();
      expect(document.querySelector(portal)).toBeNull();
    },
  );
});
