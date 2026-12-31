// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from "vue";
import { expect, it, vi } from "vite-plus/test";
import { HeroGreeting } from "../src/client/HeroGreeting.ts";
import { zh } from "../src/client/locales.ts";

it.each([
  [4, 0, 1, "greetingLateNight"],
  [5, 0, 2, "greetingMorning"],
  [11, 0, 1, "greetingCreateToday"],
  [12, 1, 0, "greetingDeepDive"],
  [17, 2, 0, "greetingWelcomeBack"],
  [18, 0, 0, "greetingEvening"],
  [10, 0, 3, null],
] as const)("selects one stable headline at %i:%i:%i", async (hour, minute, second, key) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 1, 1, hour, minute, second));
  const signed = shallowRef(false);
  const root = document.createElement("div");
  const app = createApp(() =>
    h(HeroGreeting, { useAccount: () => signed, t: (k: keyof typeof zh) => zh[k] }, () =>
      h("strong", "Default"),
    ),
  );
  try {
    app.mount(root);
    expect(root.textContent).toBe("Default");
    vi.setSystemTime(new Date(2026, 1, 1, 23, 0, 9));
    signed.value = true;
    await nextTick();
    expect(root.textContent).toBe(key ? zh[key] : "Default");
    signed.value = false;
    await nextTick();
    expect(root.querySelector("strong")?.textContent).toBe("Default");
  } finally {
    app.unmount();
    vi.useRealTimers();
  }
});
