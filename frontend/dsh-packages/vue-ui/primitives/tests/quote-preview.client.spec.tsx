// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { h } from "vue";
import { renderVue as render, cleanupVue as cleanup, flushVue as act } from "./vue-render.ts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { QuotePreview } from "../src/QuotePreview.tsx";
import { POINTER_GRACE_MS } from "../src/pointer-grace.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("QuotePreview", () => {
  it("renders the 16-pixel quote mark with its inherited fill color", async () => {
    const { container } = render(h(QuotePreview, { text: "icon text" }, undefined));
    await act(() => {});
    const icon = container.querySelector("svg");
    expect(icon?.getAttribute("viewBox")).toBe("0 0 16 16");
    expect(icon?.getAttribute("width")).toBe("16");
    expect(icon?.getAttribute("height")).toBe("16");
    const paths = [...container.querySelectorAll("svg path")];
    expect(paths).toHaveLength(2);
    expect(paths.map((path) => path.getAttribute("stroke"))).toEqual([null, null]);
    expect(paths.map((path) => path.getAttribute("fill"))).toEqual(["currentColor", "currentColor"]);
  });

  it("renders the same non-interactive preview without a removal action", async () => {
    render(h(QuotePreview, { text: "selected text" }, undefined));
    await act(() => {});
    const quote = screen.getByText("selected text").closest<HTMLElement>("[data-quote-preview]")!;
    expect(quote.getAttribute("data-quote-preview")).toBe("");
    expect(quote.getAttribute("role")).toBeNull();
    expect(quote.getAttribute("tabindex")).toBeNull();
    expect(quote.getAttribute("title")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("opens the full-text hover card on every hover without reading layout", async () => {
    const scrollWidth = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get");
    const clientWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get");
    render(h(QuotePreview, { text: "a complete excerpt" }, undefined));
    await act(() => {});
    await act(() => {
      fireEvent.pointerEnter(
        screen.getByText("a complete excerpt").closest<HTMLElement>("[data-quote-preview]")!.parentElement!,
      );
    });
    await waitFor(() => {
      expect(document.querySelector("[data-quote-popover]")?.textContent).toBe("a complete excerpt");
    });
    expect(scrollWidth).not.toHaveBeenCalled();
    expect(clientWidth).not.toHaveBeenCalled();
  });

  it("keeps the popover open while the pointer moves onto it", async () => {
    vi.useFakeTimers();
    try {
      render(h(QuotePreview, { text: "a hoverable excerpt" }, undefined));
      await act(() => {});
      const quote = screen.getByText("a hoverable excerpt").closest<HTMLElement>("[data-quote-preview]")!;
      const hoverRegion = quote.parentElement!;
      await act(() => {
        fireEvent.pointerEnter(hoverRegion);
        vi.advanceTimersByTime(0);
      });
      const popover = document.querySelector<HTMLElement>("[data-quote-popover]")!.parentElement!.parentElement!;

      await act(() => {
        fireEvent.pointerLeave(hoverRegion);
        vi.advanceTimersByTime(POINTER_GRACE_MS - 1);
        fireEvent.pointerEnter(popover);
        vi.advanceTimersByTime(POINTER_GRACE_MS * 2);
      });
      expect(document.querySelector("[data-quote-popover]")).not.toBeNull();

      await act(() => {
        fireEvent.pointerLeave(popover);
        vi.advanceTimersByTime(POINTER_GRACE_MS);
      });
      expect(document.querySelector("[data-quote-popover]")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows an owner summary inline and in its popover", async () => {
    const text = "## User Comment 1\nFile: src/index.ts\nComment:\nrename this";
    const view = render(
      h(QuotePreview, {
        text,
        summary: { label: "index.ts L78", title: "src/index.ts", detail: "L78", body: "rename this" },
      }),
    );
    await act(() => {});
    const quote = view.container.querySelector<HTMLElement>("[data-quote-preview]")!;
    const inline = quote.querySelector("[data-quote-preview-text]")!;
    expect([...inline.children].map((part) => [part.textContent, part.getAttribute("aria-hidden")])).toEqual([
      ["index.ts L78", "true"],
      ["src/index.ts L78", null],
      ["rename this", null],
    ]);
    await act(() => {
      fireEvent.pointerEnter(quote.parentElement!);
    });
    await waitFor(() => {
      expect([...document.querySelector("[data-quote-popover]")!.children].map((line) => line.textContent)).toEqual([
        "src/index.ts",
        "L78",
        "rename this",
      ]);
    });
    view.unmount();
  });
});
