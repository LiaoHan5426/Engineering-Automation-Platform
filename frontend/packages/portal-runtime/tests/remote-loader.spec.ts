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

function versionedModule(name: string) {
  return { default: { id: "console", routes: [{ path: "/", name, component: {} }] } };
}

describe("installRemoteModuleGuard", () => {
  it("keeps the previous routes and restores MF registration on a rejected upgrade", async () => {
    const router = makeRouter();
    const registry = makeRegistry("/v1.js");
    const registerRemotes = vi.fn<MfRuntimeAdapter["registerRemotes"]>();
    const loadRemote = vi
      .fn<MfRuntimeAdapter["loadRemote"]>()
      .mockResolvedValueOnce(versionedModule("v1"))
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce({
        default: {
          ...versionedModule("v2").default,
          setup: () => Promise.reject(new Error("bad setup")),
        },
      })
      .mockResolvedValueOnce({ default: { id: "console", routes: [] } });
    const controller = installRemoteModuleGuard(router, registry, { registerRemotes, loadRemote });
    await router.push("/app/console");
    registry.updateRemoteEntry!("console", { entry: "/v2.js" });
    for (const error of ["network down", "bad setup", "routes"]) {
      const reload = controller.reloadModule("console");
      expect(router.hasRoute("console:v1")).toBe(true);
      await expect(reload).rejects.toThrow(error);
      expect(router.resolve("/app/console").name).toBe("console:v1");
      expect(remoteLoadError.value).toBeNull();
      expect(registerRemotes).toHaveBeenLastCalledWith(
        [{ name: "eap_console", entry: "/v1.js", type: "module" }],
        { force: true },
      );
    }
  });

  it("restores the active route if navigation to the candidate is refused", async () => {
    const router = makeRouter();
    const registry = makeRegistry("/v1.js");
    const loadRemote = vi
      .fn<MfRuntimeAdapter["loadRemote"]>()
      .mockResolvedValueOnce(versionedModule("v1"))
      .mockResolvedValueOnce(versionedModule("v2"));
    const controller = installRemoteModuleGuard(router, registry, {
      registerRemotes: vi.fn<MfRuntimeAdapter["registerRemotes"]>(),
      loadRemote,
    });
    await router.push("/app/console");
    router.beforeEach((to) => to.name !== "console:v2");
    registry.updateRemoteEntry!("console", { entry: "/v2.js" });
    await expect(controller.reloadModule("console")).rejects.toThrow(/navigation aborted/i);
    expect(router.resolve("/app/console").name).toBe("console:v1");
    expect(router.currentRoute.value.name).toBe("console:v1");
  });

  it("ignores errors from an abandoned navigation and replaces the failed registration on retry", async () => {
    const router = makeRouter();
    const registry = makeRegistry("/broken.js");
    const registerRemotes = vi.fn<MfRuntimeAdapter["registerRemotes"]>();
    let rejectLoad!: (error: Error) => void;
    const loadRemote = vi
      .fn<MfRuntimeAdapter["loadRemote"]>()
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectLoad = reject;
          }),
      )
      .mockResolvedValueOnce(versionedModule("v2"));
    installRemoteModuleGuard(router, registry, { registerRemotes, loadRemote });
    const abandoned = router.push("/app/console");
    await vi.waitFor(() => expect(loadRemote).toHaveBeenCalledOnce());
    await router.push("/");
    rejectLoad(new Error("late error"));
    await abandoned;
    expect(remoteLoadError.value).toBeNull();
    registry.updateRemoteEntry!("console", { entry: "/v2.js" });
    await router.push("/app/console");
    expect(registerRemotes).toHaveBeenLastCalledWith(
      [{ name: "eap_console", entry: "/v2.js", type: "module" }],
      { force: true },
    );
  });

  it("serializes distinct versions and refreshes the currently mounted route", async () => {
    const router = makeRouter();
    const registry = makeRegistry("/v1.js");
    const loadRemote = vi
      .fn<MfRuntimeAdapter["loadRemote"]>()
      .mockResolvedValueOnce(versionedModule("v1"))
      .mockResolvedValueOnce(versionedModule("v2"))
      .mockResolvedValueOnce(versionedModule("v3"));
    const controller = installRemoteModuleGuard(router, registry, {
      registerRemotes: vi.fn<MfRuntimeAdapter["registerRemotes"]>(),
      loadRemote,
    });
    await router.push("/app/console?tab=one#two");
    registry.updateRemoteEntry!("console", { entry: "/v2.js" });
    const first = controller.reloadModule("console");
    registry.updateRemoteEntry!("console", { entry: "/v3.js" });
    await Promise.all([
      first,
      controller.reloadModule("console"),
      controller.reloadModule("console"),
    ]);
    expect(loadRemote).toHaveBeenCalledTimes(3);
    expect(router.currentRoute.value.name).toBe("console:v3");
    expect(router.currentRoute.value.fullPath).toBe("/app/console?tab=one#two");
  });

  it("does not resurrect an unloaded module after a pending load", async () => {
    const router = makeRouter();
    const controller = installRemoteModuleGuard(router, makeRegistry(), {
      registerRemotes: vi.fn<MfRuntimeAdapter["registerRemotes"]>(),
      loadRemote: vi.fn<MfRuntimeAdapter["loadRemote"]>().mockResolvedValue(versionedModule("v1")),
    });
    const loading = controller.reloadModule("console");
    controller.unloadModule("console");
    await expect(loading).rejects.toThrow("unloaded");
    expect(router.hasRoute("module:console")).toBe(false);
  });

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
