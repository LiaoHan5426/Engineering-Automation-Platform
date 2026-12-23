// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/dom";
import { defineComponent, h, nextTick, shallowRef } from "vue";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { renderVue as render, cleanupVue as cleanup } from "./vue-render.ts";
import { DropZone, InspectButton, Menu } from "../src/client/index.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("v0.3.0-rc.1 primitives", () => {
  it("renders InspectButton and triggers onClick", async () => {
    const onClick = vi.fn();
    render(h(InspectButton, { label: "Inspect row", onClick }));
    const btn = screen.getByRole("button", { name: "Inspect row" });
    await fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders DropZone and handles dragenter/dragover/dragleave/drop", async () => {
    const onDrop = vi.fn();
    render(
      h(DropZone, {
        rect: { left: 10, top: 20, width: 100, height: 80 },
        label: "Drop here",
        onDrop,
      }),
    );
    const zone = document.querySelector<HTMLElement>("[data-drop-zone]")!;
    expect(zone.style.left).toBe("10px");
    expect(zone.style.width).toBe("100px");

    const dt = { dropEffect: "" } as unknown as DataTransfer;
    await fireEvent.dragOver(zone, { dataTransfer: dt });
    expect(zone.hasAttribute("data-active")).toBe(true);
    expect(dt.dropEffect).toBe("copy");

    await fireEvent.drop(zone, { dataTransfer: dt });
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(zone.hasAttribute("data-active")).toBe(false);
  });

  it("supports Menu search field and maxVisibleRows", async () => {
    const query = shallowRef("");
    const onSelect = vi.fn();
    render(
      h(
        defineComponent({
          setup() {
            return () =>
              h(
                Menu,
                {
                  open: true,
                  items: [
                    { id: "a", label: "Alpha" },
                    { id: "b", label: "Beta" },
                  ],
                  maxVisibleRows: 5,
                  search: {
                    label: "Filter items",
                    clearLabel: "Clear filter",
                    value: query.value,
                    onChange: (v: string) => {
                      query.value = v;
                    },
                    emptyMessage: "Nothing found",
                  },
                  onSelect,
                  onClose: () => {},
                },
                { anchor: () => h("button", "Open") },
              );
          },
        }),
      ),
    );
    await nextTick();
    const searchbox = screen.getByRole("searchbox", { name: "Filter items" }) as HTMLInputElement;
    await fireEvent.input(searchbox, { target: { value: "be" } });
    expect(query.value).toBe("be");

    const clearBtn = screen.getByRole("button", { name: "Clear filter" });
    await fireEvent.click(clearBtn);
    expect(query.value).toBe("");
  });
});
