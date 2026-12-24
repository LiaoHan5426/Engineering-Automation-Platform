import { defineComponent, h, ref } from "vue";
import { RouterView, type Router, type RouteRecordRaw } from "vue-router";
import { loadRemote, registerRemotes } from "@module-federation/runtime";
import type { AppRegistry, RemoteModuleEntry, RemoteModuleRoute } from "@eap/access";

export const remoteLoading = ref(false);
export const remoteLoadError = ref<string | null>(null);

export interface MfRuntimeAdapter {
  registerRemotes: typeof registerRemotes;
  loadRemote: typeof loadRemote;
}

const PassthroughRouterView = defineComponent({
  name: "PortalModuleOutlet",
  setup() {
    return () => h(RouterView);
  },
});

function normalizeChildPath(rawPath: string): string {
  const stripped = rawPath.replace(/^\/+/, "");
  return stripped;
}

function toChildRoute(appId: string, route: RemoteModuleRoute): RouteRecordRaw {
  const base = {
    path: normalizeChildPath(route.path),
    component: route.component as never,
    ...(route.name ? { name: `${appId}:${route.name}` } : {}),
    ...(route.meta ? { meta: route.meta } : {}),
  };
  if (route.children && route.children.length > 0) {
    return {
      ...base,
      children: route.children.map((child) => toChildRoute(appId, child)),
    } as RouteRecordRaw;
  }
  return base as RouteRecordRaw;
}

export interface RemoteModuleController {
  /** Unmounts any cached routes for `appId` and forces re-registration on next load. */
  unloadModule(appId: string): void;
  /** Unmounts and immediately reloads `appId` from the current registry entry. */
  reloadModule(appId: string): Promise<void>;
}

/**
 * Installs a `beforeEach` guard that lazily registers and mounts `remote-mf` modules
 * under a dedicated `module:<appId>` parent route, supporting in-flight deduplication,
 * entry-URL version swaps, and clean route unloading.
 */
export function installRemoteModuleGuard(
  router: Router,
  registry: AppRegistry,
  mf: MfRuntimeAdapter = { registerRemotes, loadRemote },
): RemoteModuleController {
  const loadedEntries = new Map<string, string>();
  const inFlight = new Map<string, Promise<void>>();

  function removeModuleRoutes(appId: string): void {
    const parentName = `module:${appId}`;
    if (router.hasRoute(parentName)) {
      router.removeRoute(parentName);
    }
    loadedEntries.delete(appId);
  }

  async function ensureModuleLoaded(appId: string, forceReload = false): Promise<void> {
    const app = registry.get(appId);
    if (!app || app.mount.kind !== "remote-mf") return;
    const { remoteName, entry: entryUrl, exposedModule } = app.mount;

    if (!forceReload && loadedEntries.get(appId) === entryUrl) {
      return;
    }

    const pending = inFlight.get(appId);
    if (pending) return pending;

    const isSwap = forceReload || loadedEntries.has(appId);
    const task = (async () => {
      if (isSwap) {
        removeModuleRoutes(appId);
      }
      mf.registerRemotes(
        [{ name: remoteName, entry: entryUrl, type: "module" }],
        isSwap ? { force: true } : undefined,
      );
      const specifier = `${remoteName}/${exposedModule.replace(/^\.\//, "")}`;
      const mod = await mf.loadRemote<{ default: RemoteModuleEntry }>(specifier);
      const entry = mod?.default;
      if (!entry) {
        throw new Error(`Remote module "${appId}" did not export default RemoteModuleEntry`);
      }
      if (entry.id !== appId) {
        throw new Error(`Remote module id mismatch: expected "${appId}", got "${entry.id}"`);
      }
      const basePath = appId === "website" ? "/" : `/app/${appId}`;
      if (entry.setup) {
        await entry.setup({ appId, basePath });
      }
      if (basePath === "/" && router.hasRoute("portal-home")) {
        router.removeRoute("portal-home");
      }
      router.addRoute({
        path: basePath,
        name: `module:${appId}`,
        component: PassthroughRouterView,
        children: entry.routes.map((route) => toChildRoute(appId, route)),
      });
      loadedEntries.set(appId, entryUrl);
    })().finally(() => {
      inFlight.delete(appId);
    });

    inFlight.set(appId, task);
    return task;
  }

  router.beforeEach(async (to) => {
    const match = /^\/app\/([a-z][a-z0-9-]*)/.exec(to.path);
    const appId = to.path === "/" ? "website" : match?.[1];
    if (!appId) {
      remoteLoadError.value = null;
      return true;
    }
    const app = registry.get(appId);
    if (!app || app.mount.kind !== "remote-mf") {
      return true;
    }
    if (loadedEntries.get(appId) === app.mount.entry) {
      remoteLoadError.value = null;
      return true;
    }

    remoteLoading.value = true;
    remoteLoadError.value = null;
    try {
      await ensureModuleLoaded(appId);
      return to.fullPath;
    } catch (err) {
      remoteLoadError.value = err instanceof Error ? err.message : String(err);
      return false;
    } finally {
      remoteLoading.value = false;
    }
  });

  return {
    unloadModule: removeModuleRoutes,
    reloadModule: (appId: string) => ensureModuleLoaded(appId, true),
  };
}
