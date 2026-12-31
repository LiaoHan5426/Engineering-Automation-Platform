import { readFileSync } from "node:fs";
import { compile, createApp, h, nextTick, reactive } from "vue/dist/vue.esm-bundler.js";
import { expect, it } from "vite-plus/test";

// Exercise the real shell and frame templates without starting a Remote or probing a Host.
const shell = readFileSync(
  new URL("../../../portals/portal/src/shell/App.vue", import.meta.url),
  "utf8",
);
const body = shell.slice(
  shell.indexOf('<div class="portal-main-wrap"'),
  shell.indexOf("</AppShell>"),
);
const frame = readFileSync(new URL("../src/IframeHost.vue", import.meta.url), "utf8");
const frameTemplate = frame.split("<template>")[1]!.split("</template>")[0]!;

it("keeps the workbench DOM alive and offscreen across tabs, offline and Remote failures", async () => {
  const state = reactive({
    isOffline: false,
    remoteLoadError: "",
    isIframeActive: true,
    activeAppId: "workbench",
    activePath: "/",
    registry: {},
    isMaximized: false,
    isHostOffline: false,
    showTabbar: false,
    reloadPage: () => {},
    goWebsite: () => {},
  });
  const app = createApp({
    setup: () => state,
    render: compile(body),
    components: {
      PortalTabBar: () => null,
      RouterView: () => h("main"),
      FallbackPage: () => h("aside"),
      IframeHost: {
        props: ["activeAppId", "hostOffline", "registry", "activePath", "maximized"],
        setup: (props: { activeAppId: string | null }) => ({
          props,
          frames: [{ appId: "workbench", src: "about:blank", title: "DSH" }],
          frameStatus: { workbench: "ready" },
          get activeIframeApp() {
            return props.activeAppId === "workbench";
          },
        }),
        components: { Button: () => null },
        render: compile(frameTemplate),
      },
    },
  });
  const root = document.createElement("div");
  document.body.append(root);
  app.mount(root);
  try {
    const original = root.querySelector("iframe");
    expect(original).not.toBeNull();
    for (const change of [
      { activeAppId: "console", isIframeActive: false },
      { remoteLoadError: "bad entry" },
      { remoteLoadError: "", activeAppId: "workbench", isIframeActive: true, isOffline: true },
    ]) {
      Object.assign(state, change);
      await nextTick();
      expect(root.querySelector("iframe")).toBe(original);
      expect(root.querySelector<HTMLElement>(".iframe-host-layer")!.style.display).not.toBe("none");
      expect(original?.closest(".is-hidden")).not.toBeNull();
      expect(Boolean(root.querySelector("aside"))).toBe(
        Boolean(state.isOffline || state.remoteLoadError),
      );
    }
    state.isOffline = false;
    await nextTick();
    expect(root.querySelector("iframe")).toBe(original);
    expect(original?.closest(".is-hidden")).toBeNull();
  } finally {
    app.unmount();
    root.remove();
  }
});
