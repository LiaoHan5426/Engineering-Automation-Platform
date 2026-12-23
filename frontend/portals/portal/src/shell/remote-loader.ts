import { ref } from "vue";
import type { Router, RouteRecordRaw } from "vue-router";
import { loadRemote, registerRemotes } from "@module-federation/runtime";
import type { AppRegistry, RemoteModuleEntry, RemoteModuleRoute } from "@eap/access";

export const remoteLoading = ref(false);
export const remoteLoadError = ref<string | null>(null);

function toVueRoute(appId: string, route: RemoteModuleRoute, isRoot = false): RouteRecordRaw {
  const normalized = route.path.startsWith("/") ? route.path : `/${route.path}`;
  const path = isRoot ? `/app/${appId}${normalized === "/" ? "" : normalized}` : normalized;
  const base = {
    path,
    component: route.component as never,
    ...(route.name ? { name: `${appId}:${route.name}` } : {}),
    ...(route.meta ? { meta: route.meta } : {}),
  };
  if (route.children && route.children.length > 0) {
    return {
      ...base,
      children: route.children.map((child) => toVueRoute(appId, child, false)),
    } as RouteRecordRaw;
  }
  return base as RouteRecordRaw;
}

/**
 * Installs a beforeEach guard that lazily registers and mounts `remote-mf` modules
 * with in-flight promise deduplication and error isolation.
 */
export function installRemoteModuleGuard(router: Router, registry: AppRegistry): void {
  const loaded = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  async function ensureModuleLoaded(appId: string): Promise<void> {
    if (loaded.has(appId)) return;
    const pending = inFlight.get(appId);
    if (pending) return pending;

    const app = registry.get(appId);
    if (!app || app.mount.kind !== "remote-mf") return;
    const { remoteName, entry: entryUrl, exposedModule } = app.mount;

    const task = (async () => {
      registerRemotes([{ name: remoteName, entry: entryUrl, type: "module" }]);
      const specifier = `${remoteName}/${exposedModule.replace(/^\.\//, "")}`;
      const mod = await loadRemote<{ default: RemoteModuleEntry }>(specifier);
      const entry = mod?.default;
      if (!entry) {
        throw new Error(`Remote module "${appId}" did not export default RemoteModuleEntry`);
      }
      if (entry.id !== appId) {
        throw new Error(`Remote module id mismatch: expected "${appId}", got "${entry.id}"`);
      }
      if (entry.setup) {
        await entry.setup({ appId, basePath: `/app/${appId}` });
      }
      for (const route of entry.routes) {
        router.addRoute(toVueRoute(appId, route, true));
      }
      loaded.add(appId);
    })().finally(() => {
      inFlight.delete(appId);
    });

    inFlight.set(appId, task);
    return task;
  }

  router.beforeEach(async (to) => {
    const match = /^\/app\/([a-z][a-z0-9-]*)/.exec(to.path);
    if (!match) {
      remoteLoadError.value = null;
      return true;
    }
    const appId = match[1]!;
    if (loaded.has(appId)) {
      remoteLoadError.value = null;
      return true;
    }
    const app = registry.get(appId);
    if (!app || app.mount.kind !== "remote-mf") {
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
}
