import { defineComponent, h, ref } from "vue";
import { RouterView, type Router, type RouteRecordRaw } from "vue-router";
import { loadRemote, registerRemotes } from "@module-federation/runtime";
import type { AppManifest, AppRegistry, RemoteModuleEntry, RemoteModuleRoute } from "@eap/access";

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
  if (!route.component) throw new Error(`Invalid routes for "${appId}": missing component`);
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
  /** Replaces routes after validation; rejects on failure so the caller can restore the registry. */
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
  type Target = Extract<AppManifest["mount"], { kind: "remote-mf" }>;
  const loaded = new Map<string, { target: Target; route: RouteRecordRaw }>();
  const inFlight = new Map<string, { target: Target; task: Promise<void>; generation: number }>();
  const generations = new Map<string, number>();
  const registered = new Set<string>();
  const refreshing = new Set<string>();
  let navigation = 0;

  function matches(previous: Target | undefined, next: Target) {
    return previous?.entry === next.entry && previous.version === next.version;
  }

  function register(target: Target, force: boolean) {
    mf.registerRemotes(
      [{ name: target.remoteName, entry: target.entry, type: "module" }],
      force || registered.has(target.remoteName) ? { force: true } : undefined,
    );
    registered.add(target.remoteName);
  }

  function removeModuleRoutes(appId: string): void {
    const parentName = `module:${appId}`;
    if (router.hasRoute(parentName)) {
      router.removeRoute(parentName);
    }
    loaded.delete(appId);
    generations.set(appId, (generations.get(appId) ?? 0) + 1);
  }

  async function ensureModuleLoaded(appId: string, forceReload = false): Promise<void> {
    const app = registry.get(appId);
    if (!app || app.mount.kind !== "remote-mf") return;
    const target = { ...app.mount };
    const { remoteName, exposedModule } = target;
    const generation = generations.get(appId) ?? 0;
    function assertCurrent() {
      if ((generations.get(appId) ?? 0) !== generation)
        throw new Error(`Module "${appId}" unloaded`);
    }
    const pending = inFlight.get(appId);
    if (pending?.generation === generation && matches(pending.target, target)) return pending.task;
    if (!pending && !forceReload && matches(loaded.get(appId)?.target, target)) return;

    // MF registrations are mutable by remote name. Serialize distinct versions, not different apps.
    const task = (async () => {
      if (pending) await pending.task.catch(() => undefined);
      assertCurrent();
      const previous = loaded.get(appId);
      let replacing = false;
      try {
        register(target, forceReload);
        const specifier = `${remoteName}/${exposedModule.replace(/^\.\//, "")}`;
        const mod = await mf.loadRemote<{ default: RemoteModuleEntry }>(specifier);
        assertCurrent();
        const entry = mod?.default;
        if (!entry) {
          throw new Error(`Remote module "${appId}" did not export default RemoteModuleEntry`);
        }
        if (entry.id !== appId) {
          throw new Error(`Remote module id mismatch: expected "${appId}", got "${entry.id}"`);
        }
        const basePath = appId === "website" ? "/" : `/app/${appId}`;
        if (!Array.isArray(entry.routes) || !entry.routes.length)
          throw new Error(`Invalid routes for "${appId}"`);
        const route: RouteRecordRaw = {
          path: basePath,
          name: `module:${appId}`,
          component: PassthroughRouterView,
          children: entry.routes.map((child) => toChildRoute(appId, child)),
        };
        await entry.setup?.({ appId, basePath });
        assertCurrent();
        // Vue Router replaces an existing named route, including children, during addRoute.
        replacing = true;
        router.addRoute(route);
        if (basePath === "/" && router.hasRoute("portal-home")) router.removeRoute("portal-home");
        const current = router.currentRoute.value;
        if (forceReload && current.matched.some((record) => record.name === route.name)) {
          // The replacement must not wait on its own in-flight task inside beforeEach.
          refreshing.add(appId);
          try {
            const failure = await router.replace(current.fullPath);
            if (failure) throw failure;
            assertCurrent();
          } finally {
            refreshing.delete(appId);
          }
        }
        loaded.set(appId, { target, route });
      } catch (error) {
        if (replacing && (generations.get(appId) ?? 0) === generation) {
          if (router.hasRoute(`module:${appId}`)) router.removeRoute(`module:${appId}`);
          if (previous) router.addRoute(previous.route);
        }
        if (previous && loaded.has(appId)) register(previous.target, true);
        throw error;
      }
    })().finally(() => {
      if (inFlight.get(appId)?.task === task) inFlight.delete(appId);
    });

    inFlight.set(appId, { target, task, generation });
    return task;
  }

  router.beforeEach(async (to) => {
    const request = ++navigation;
    remoteLoadError.value = null;
    remoteLoading.value = false;
    const match = /^\/app\/([a-z][a-z0-9-]*)/.exec(to.path);
    const appId = to.path === "/" ? "website" : match?.[1];
    if (!appId) return true;
    const app = registry.get(appId);
    if (!app || app.mount.kind !== "remote-mf") {
      return true;
    }
    if (refreshing.has(appId) || matches(loaded.get(appId)?.target, app.mount)) return true;

    remoteLoading.value = true;
    try {
      await ensureModuleLoaded(appId);
      return request === navigation ? to.fullPath : false;
    } catch (err) {
      if (request !== navigation) return false;
      if (loaded.has(appId)) return true;
      remoteLoadError.value = err instanceof Error ? err.message : String(err);
      return false;
    } finally {
      if (request === navigation) remoteLoading.value = false;
    }
  });

  return {
    unloadModule: removeModuleRoutes,
    reloadModule: (appId) => ensureModuleLoaded(appId, true),
  };
}
