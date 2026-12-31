// @vitest-environment jsdom
import { createApp, h, nextTick } from "vue";
import { expect, it, vi } from "vite-plus/test";
import { ZoomViewport } from "../src/client/zoom/ZoomViewport.tsx";

it("delegates measured fit and accumulated pinch to the renderer without moving the scrollport", async () => {
  const controller = new AbortController();
  const applyZoom = vi.fn();
  const onPreference = vi.fn();
  const root = document.createElement("div");
  const app = createApp(() =>
    h(ZoomViewport, {
      preference: { kind: "fit-width" },
      intrinsicWidth: 2000,
      signal: controller.signal,
      labels: {
        controls: "Zoom",
        menu: "Menu",
        out: "Out",
        into: "In",
        fitWidth: "Fit",
        value: String,
      },
      applyZoom,
      onPreference,
      children: h("div"),
      scrollportRef(node: HTMLElement | null) {
        if (node) Object.defineProperty(node, "clientWidth", { value: 400 });
      },
    }),
  );
  try {
    app.mount(root);
    await nextTick();
    expect(applyZoom.mock.calls).toEqual([[0.2, { autoFit: true }]]);
    const port = root.querySelector<HTMLElement>("[data-document-zoom-scrollport]")!;
    const pinch = (deltaY: number) =>
      port.dispatchEvent(
        new WheelEvent("wheel", { ctrlKey: true, clientX: 32, clientY: 50, deltaY }),
      );
    pinch(5);
    expect(applyZoom).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 4; i++) pinch(-1);
    expect(applyZoom).toHaveBeenLastCalledWith(0.21, { origin: { clientX: 32, clientY: 50 } });
    expect(port.scrollTop).toBe(0);
    controller.abort();
    pinch(-40);
    expect(applyZoom).toHaveBeenCalledTimes(2);
    expect(onPreference).not.toHaveBeenCalled();
  } finally {
    app.unmount();
  }
});
