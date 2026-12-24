import { describe, expect, it, vi } from "vite-plus/test";
import { createMemoryHistory, createRouter } from "vue-router";
import { createRegistry, type AppManifest, type RemoteModuleEntry } from "@eap/access";
import {
  installRemoteModuleGuard,
  remoteLoadError,
  remoteLoading,
  type MfRuntimeAdapter,
} from "../src/remote-loader.ts";

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "home", component: { template: "<div>home</div>" } },
      {
        path: "/app/:appId/:pathMatch(.*)*",
        name: "portal-app-loading",
        component: { template: "<div>loading</div>" },
      },
    ],
  });
}

function makeRegistry(entryUrl = "http://127.0.0.1:5181/remoteEntry.js") {
  const manifests: AppManifest[] = [
    {
      id: "console",
      title: "控制台",
      source: "module",
      mount: {
        kind: "remote-mf",
        remoteName: "eap_console",
        entry: entryUrl,
        exposedModule: "./entry",
      },
    },
  ];
  return createRegistry(manifests);
}

describe("installRemoteModuleGuard", () => {
  it("lazily registers and mounts remote module routes without No match warnings", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const router = makeRouter();
    const setupSpy = vi.fn<NonNullable<RemoteModuleEntry["setup"]>>();
    const mf: MfRuntimeAdapter = {
      registerRemotes: vi.fn<MfRuntimeAdapter["registerRemotes"]>(),
      loadRemote: vi.fn<MfRuntimeAdapter["loadRemote"]>().mockResolvedValue({
        default: {
          id: "console",
          setup: setupSpy,
          routes: [{ path: "/", name: "home", component: { template: "<div>console</div>" } }],
        } satisfies RemoteModuleEntry,
      }),
    };

    installRemoteModuleGuard(router, makeRegistry(), mf);
    await router.push("/app/console");

    expect(mf.registerRemotes).toHaveBeenCalledTimes(1);
    expect(mf.loadRemote).toHaveBeenCalledWith("eap_console/entry");
    expect(setupSpy).toHaveBeenCalledWith({ appId: "console", basePath: "/app/console" });
    expect(router.hasRoute("module:console")).toBe(true);
    expect(router.currentRoute.value.name).toBe("console:home");
    expect(remoteLoadError.value).toBeNull();
    expect(remoteLoading.value).toBe(false);
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("deduplicates concurrent loads and supports reloadModule with force: true", async () => {
    const router = makeRouter();
    let version = 1;
    let resolveLoad!: (val: { default: RemoteModuleEntry }) => void;
    const mf: MfRuntimeAdapter = {
      registerRemotes: vi.fn<MfRuntimeAdapter["registerRemotes"]>(),
      loadRemote: vi.fn<MfRuntimeAdapter["loadRemote"]>().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveLoad = resolve;
          }),
      ),
    };

    const controller = installRemoteModuleGuard(router, makeRegistry(), mf);
    const p1 = router.push("/app/console");
    const p2 = router.push("/app/console");

    await vi.waitFor(() => expect(resolveLoad).toBeTypeOf("function"));
    resolveLoad({
      default: {
        id: "console",
        routes: [{ path: "/", name: `v${version}`, component: { template: "<div/>" } }],
      },
    });
    await Promise.all([p1, p2]);
    expect(mf.loadRemote).toHaveBeenCalledTimes(1);

    version = 2;
    let resolveReload!: (val: { default: RemoteModuleEntry }) => void;
    (mf.loadRemote as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveReload = resolve;
        }),
    );
    const reloadPromise = controller.reloadModule("console");
    await vi.waitFor(() => expect(resolveReload).toBeTypeOf("function"));
    resolveReload({
      default: {
        id: "console",
        routes: [{ path: "/", name: `v${version}`, component: { template: "<div/>" } }],
      },
    });
    await reloadPromise;

    expect(mf.registerRemotes).toHaveBeenLastCalledWith(
      [{ name: "eap_console", entry: "http://127.0.0.1:5181/remoteEntry.js", type: "module" }],
      { force: true },
    );
    expect(router.hasRoute("console:v2")).toBe(true);
    expect(router.hasRoute("console:v1")).toBe(false);
  });

  it("captures load errors in remoteLoadError without leaving stale loaded state", async () => {
    const router = makeRouter();
    const mf: MfRuntimeAdapter = {
      registerRemotes: vi.fn<MfRuntimeAdapter["registerRemotes"]>(),
      loadRemote: vi
        .fn<MfRuntimeAdapter["loadRemote"]>()
        .mockRejectedValue(new Error("network down")),
    };

    installRemoteModuleGuard(router, makeRegistry(), mf);
    await router.push("/app/console");

    expect(remoteLoadError.value).toBe("network down");
    expect(remoteLoading.value).toBe(false);
    expect(router.hasRoute("module:console")).toBe(false);
  });
});
