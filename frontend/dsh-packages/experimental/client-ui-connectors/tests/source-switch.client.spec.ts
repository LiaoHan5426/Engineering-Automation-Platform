// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from "vue";
import { expect, it, vi } from "vite-plus/test";
import { SourceSwitch } from "../src/client/SourceSwitch.ts";
import type { ImportSourceKind } from "../src/types.ts";

it("reveals keyboard focus without changing the selected source, then centers the selection", async () => {
  const kinds: ImportSourceKind[] = ["codex", "claude-code", "kimi-code", "zcode", "antigravity"];
  const active = ref<ImportSourceKind>("codex");
  const disabled = ref(false);
  const root = document.body.appendChild(document.createElement("div"));
  const app = createApp(() =>
    h(SourceSwitch, {
      id: "source",
      label: "Sources",
      value: active.value,
      disabled: disabled.value,
      options: kinds.map((value) => ({ value, label: value })),
      onChange: (kind: ImportSourceKind) => {
        active.value = kind;
      },
    }),
  );
  try {
    app.mount(root);
    const buttons = root.querySelectorAll("button");
    expect(buttons).toHaveLength(5);
    const last = buttons[4]!;
    const track = last.parentElement!;
    const scrollTo = vi.fn();
    Object.defineProperties(track, {
      clientWidth: { value: 200 },
      scrollWidth: { value: 500 },
      scrollTo: { value: scrollTo },
    });
    Object.defineProperties(last, { offsetLeft: { value: 400 }, offsetWidth: { value: 100 } });
    last.focus();
    expect(scrollTo).toHaveBeenCalledWith({ left: 350, behavior: "instant" });
    expect(active.value).toBe("codex");
    last.click();
    await nextTick();
    expect(last.getAttribute("aria-pressed")).toBe("true");
    expect(last.getAttribute("aria-controls")).toBe("source-antigravity-panel");
    expect(scrollTo).toHaveBeenCalledWith({ left: 350, behavior: "auto" });
    disabled.value = true;
    await nextTick();
    buttons[0]!.click();
    expect(active.value).toBe("antigravity");
  } finally {
    app.unmount();
    root.remove();
  }
});
