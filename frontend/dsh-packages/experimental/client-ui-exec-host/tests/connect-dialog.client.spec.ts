// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from "vue";
import { expect, it, vi } from "vite-plus/test";
import { RemoteError } from "@deepseek-ai/dsh-typert-protocol";
import { ExecHostConnectDialog } from "../src/client/ExecHostConnectDialog.tsx";
import type { Opening } from "../src/client/host-connection.ts";
import { en } from "../src/client/locales.ts";

it("announces progress, shows diagnostics as text and moves focus before retry", async () => {
  const host = { handle: "a", displayName: "Alpha" };
  const opening = shallowRef<Opening>({ host, logs: ["<b>hello</b>"], stage: "daemon" });
  const onCancel = vi.fn();
  const onRetry = vi.fn(() => {
    opening.value = { host, logs: [] };
  });
  const t = (key: keyof typeof en) => en[key];
  const app = createApp(() =>
    h(ExecHostConnectDialog, { opening: opening.value, onCancel, onRetry, t }),
  );
  const root = document.body.appendChild(document.createElement("div"));
  try {
    app.mount(root);
    await nextTick();
    const dialog = document.querySelector("[role=dialog]")!;
    expect(dialog.querySelector("[role=status]")?.textContent).toContain(en["stage.daemon"]);
    expect(dialog.querySelector("progress")?.value).toBe(3);
    expect(dialog.querySelector("[role=region]")?.textContent).toContain("<b>hello</b>");
    expect(dialog.querySelector("b")).toBeNull();
    opening.value = {
      ...opening.value,
      failure: new RemoteError("execHostOption/unknown-host", "gone", { handle: "a" }),
    };
    await nextTick();
    expect(dialog.querySelector("[role=alert]")?.textContent).toBe(en.hostUnavailable);
    const button = (label: string) =>
      Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === label)!;
    button(en.connectRetry).focus();
    button(en.connectRetry).click();
    await nextTick();
    expect(onRetry).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(button(en.cancel));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(onCancel).toHaveBeenCalledOnce();
  } finally {
    app.unmount();
    root.remove();
  }
  expect(document.querySelector("[role=dialog]")).toBeNull();
});
