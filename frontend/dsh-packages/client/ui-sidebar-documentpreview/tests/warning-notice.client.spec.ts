// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from "vue";
import { expect, it } from "vite-plus/test";
import { WarningNotice } from "../src/client/WarningNotice.tsx";

it("anchors page details, restores keyboard focus and resets after warnings clear", async () => {
  const root = document.body.appendChild(document.createElement("div"));
  const items = shallowRef(["Page 2"]);
  const app = createApp(() =>
    h(WarningNotice, {
      marker: "pdf-page",
      items: items.value,
      triggerLabel: "Details",
      title: "Pages",
      description: "Unavailable",
      countLabel: "One",
      closeLabel: "Close",
    }),
  );
  try {
    app.mount(root);
    const button = () => root.querySelector<HTMLButtonElement>("[data-pdf-page-warning] button")!;
    button().click();
    await nextTick();
    const panel = document.getElementById(button().getAttribute("aria-controls")!)!;
    expect(panel.querySelector("li")?.textContent).toBe("Page 2");
    expect(document.activeElement).toBe(panel);
    panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await nextTick();
    expect(document.activeElement).toBe(button());
    expect(panel.isConnected).toBe(false);
    button().click();
    await nextTick();
    items.value = [];
    await nextTick();
    expect(button()).toBeNull();
    items.value = ["Page 4"];
    await nextTick();
    expect(button().getAttribute("aria-expanded")).toBe("false");
  } finally {
    app.unmount();
    root.remove();
  }
});
