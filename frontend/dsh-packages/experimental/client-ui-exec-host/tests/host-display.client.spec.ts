// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from "vue";
import { expect, it } from "vite-plus/test";
import { ExecHostMark, ExecHostRow } from "../src/client/ExecHostRow.tsx";
import type { ExecHostListStatus } from "../src/client/hosts.ts";

it("projects one host list into the workspace mark and environment row, without polling", async () => {
  const selected = shallowRef<{ id: string; cwd: string } | null | undefined>();
  const hosts = shallowRef([{ handle: "dev", displayName: "Build machine" }]);
  const status = shallowRef<ExecHostListStatus>("pending");
  const props = {
    useProjection: () => selected,
    useExecHosts: () => hosts,
    useExecHostsStatus: () => status,
    t: (key: string, params?: { host: string }) => key + (params?.host ?? ""),
  };
  const root = document.body.appendChild(document.createElement("div"));
  const app = createApp(() => [h(ExecHostMark, props), h(ExecHostRow, props)]);
  try {
    app.mount(root);
    expect(root.textContent).toBe("");
    selected.value = { id: "dev", cwd: "/src" };
    await nextTick();
    const mark = () => root.querySelector("[data-exec-host-mark]");
    const row = () => root.querySelector("[data-session-panel-exec-host]");
    expect(mark()?.textContent).toBe("");
    expect(row()).toBeNull();
    status.value = "listed";
    await nextTick();
    expect(mark()?.textContent).toContain("markLabelBuild machine");
    expect(row()?.textContent).toBe("Build machine/src");
    hosts.value = [];
    status.value = "failed";
    await nextTick();
    expect(row()?.textContent).toBe("dev/src");
    expect(mark()?.textContent).toContain("markLabeldev");
    selected.value = null;
    await nextTick();
    expect(mark()).toBeNull();
    expect(row()).toBeNull();
  } finally {
    app.unmount();
    root.remove();
  }
});
