// @vitest-environment jsdom
import { renderVue as render } from "./vue-render.ts";
import { h, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { StateDot } from "../src/StateDot.tsx";
import type { StateDotState } from "../src/StateDot.tsx";

afterEach(() => { Reflect.deleteProperty(document, "timeline"); });

describe("StateDot", () => {
  it.each(["done", "warning", "ongoing", "error", "idle"] as const)(
    "renders state %s as data-state",
    (state) => {
      const { container } = render(h(StateDot, { state }));
      const dot = container.firstElementChild as HTMLElement;
      expect(dot.dataset["state"]).toBe(state);
      expect(dot.getAttribute("aria-hidden")).toBe("true");
    },
  );
  it("renders solid states as a dot and ongoing as one arc inside two clip windows", () => {
    const { container, rerender } = render(h(StateDot, { state: "done" }));
    expect(container.firstElementChild?.tagName).toBe("SPAN");
    rerender(h(StateDot, { state: "ongoing" }));
    const spinner = container.firstElementChild as HTMLElement;
    expect(spinner.dataset["state"]).toBe("ongoing");
    const sides = [...spinner.querySelectorAll<HTMLElement>("[data-side]")];
    expect(sides.map((side) => side.dataset["side"])).toEqual(["left", "right"]);
    expect(sides.map((side) => side.firstElementChild === null)).toEqual([false, false]);
  });
  it("sizes via the size prop in both shapes", () => {
    const { container, rerender } = render(h(StateDot, { state: "done", size: 12 }));
    const dot = container.firstElementChild as HTMLElement;
    expect(dot.style.width).toBe("12px");
    expect(dot.style.height).toBe("12px");
    rerender(h(StateDot, { state: "ongoing", size: 12 }));
    const ring = container.firstElementChild as HTMLElement;
    expect(ring.style.width).toBe("12px");
    expect(ring.style.height).toBe("12px");
  });
  it("defaults solid dots to 10px and the ongoing loader to 14px", () => {
    const { container, rerender } = render(h(StateDot, { state: "done" }));
    const dot = container.firstElementChild as HTMLElement;
    expect(dot.style.width).toBe("10px");
    expect(dot.style.height).toBe("10px");
    rerender(h(StateDot, { state: "ongoing" }));
    const spinner = container.firstElementChild as HTMLElement;
    expect(spinner.style.width).toBe("14px");
    expect(spinner.style.height).toBe("14px");
  });
  it("rejects unknown states at the type level", () => {
    const bad = (state: StateDotState) => state;
    // @ts-expect-error 'paused' is not one of the five states
    expect(bad("paused")).toBe("paused");
  });
});

it("renders completed steps with a check and pending steps without one", () => {
  const { container, rerender } = render(
    h(StateDot, { state: "done", appearance: "step", size: 16 }),
  );
  expect(container.querySelector('[data-state="done"] svg')).toBeTruthy();
  rerender(h(StateDot, { state: "idle", appearance: "step", size: 16 }));
  expect(container.querySelector('[data-state="idle"] svg')).toBeNull();
  expect(container.firstElementChild?.className).toContain("step");
});

describe("StateDot ongoing phase", () => {
  it("aligns loader phase via CSS custom property on mount and animationstart", async () => {
    Object.defineProperty(document, "timeline", {
      configurable: true,
      value: { currentTime: 300 },
    });
    const { container, unmount } = render(h(StateDot, { state: "ongoing" }));
    await nextTick();
    const spinner = container.firstElementChild as HTMLElement;
    expect(spinner.style.getPropertyValue("--dsh-state-dot-phase")).not.toBe("");
    unmount();
  });
});
