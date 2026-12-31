import { describe, expect, it, vi } from "vite-plus/test";
import { createMemoryHistory, createRouter } from "vue-router";
import {
  createPortalAuth,
  installAuthGuard,
  isAuthenticated,
  isPublicPortalPath,
  PORTAL_USER_STORAGE_KEY,
  resolveSafeRedirect,
} from "../src/auth-guard.ts";

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div>home</div>" } },
      { path: "/app/website", component: { template: "<div>website</div>" } },
      { path: "/app/workspace", component: { template: "<div>workspace</div>" } },
      { path: "/app/console", component: { template: "<div>console</div>" } },
      { path: "/app/admin", component: { template: "<div>admin</div>" } },
      { path: "/403", component: { template: "<div>forbidden</div>" } },
    ],
  });
}

function memoryStore() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

describe("portal auth guard", () => {
  const ui = { dev: true, mode: "ui", enableMsw: true };
  it("never accepts a stored mock user outside dev:ui with MSW", () => {
    const storage = memoryStore();
    storage.setItem(PORTAL_USER_STORAGE_KEY, "admin");
    for (const env of [
      { ...ui, dev: false },
      { ...ui, mode: "development" },
      { ...ui, enableMsw: false },
    ]) {
      const auth = createPortalAuth(env, storage);
      expect(auth.mock).toBe(false);
      expect(auth.login("admin")).toBe(false);
      expect(auth.currentUser()).toBe("");
      expect(auth.isAuthed()).toBe(false);
      expect(auth.canAccess("admin")).toBe(false);
    }
  });

  it("checks mock permissions before loading protected modules and clears logout state", async () => {
    const auth = createPortalAuth(ui, memoryStore());
    expect(auth.login("  ")).toBe(false);
    expect(auth.login(" alice ")).toBe(true);
    expect(auth.currentUser()).toBe("alice");
    expect(auth.canAccess("workspace")).toBe(true);
    expect(auth.canAccess("workbench")).toBe(true);
    expect(auth.canAccess("console")).toBe(false);
    const router = makeRouter();
    installAuthGuard(router, auth);
    const loaded: string[] = [];
    router.beforeEach((to) => {
      loaded.push(to.path);
    });
    await router.push("/app/admin");
    expect(loaded).toEqual(["/403"]);
    expect(auth.login("admin")).toBe(true);
    expect(auth.canAccess("console")).toBe(true);
    expect(auth.canAccess("unknown")).toBe(false);
    await router.push("/app/admin");
    expect(router.currentRoute.value.path).toBe("/app/admin");
    auth.logout();
    expect(auth.isAuthed()).toBe(false);
    expect(auth.canAccess("workspace")).toBe(false);
  });

  it("recognizes public vs protected portal paths", () => {
    expect(isPublicPortalPath("/")).toBe(true);
    expect(isPublicPortalPath("/app/website")).toBe(true);
    expect(isPublicPortalPath("/app/website/docs")).toBe(true);
    expect(isPublicPortalPath("/app/workspace")).toBe(false);
    expect(isPublicPortalPath("/app/console")).toBe(false);
    expect(isPublicPortalPath("/app/admin")).toBe(false);
  });

  it("validates safe redirect targets", () => {
    expect(resolveSafeRedirect("/app/console/users?tab=1")).toBe("/app/console/users?tab=1");
    expect(resolveSafeRedirect("https://evil.example.com")).toBe("/app/workspace");
    expect(resolveSafeRedirect("//evil.example.com")).toBe("/app/workspace");
    expect(resolveSafeRedirect("")).toBe("/app/workspace");
    expect(resolveSafeRedirect(null)).toBe("/app/workspace");
  });

  it("checks authentication against storage key", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
    };
    expect(isAuthenticated(storage)).toBe(false);
    store.set(PORTAL_USER_STORAGE_KEY, "  ");
    expect(isAuthenticated(storage)).toBe(false);
    store.set(PORTAL_USER_STORAGE_KEY, "alice");
    expect(isAuthenticated(storage)).toBe(true);
  });

  it("redirects unauthenticated /app/* navigation to /login.html with redirect param", async () => {
    const router = makeRouter();
    const redirectToLogin = vi.fn<(url: string) => void>();
    let authed = false;
    installAuthGuard(router, {
      isAuthed: () => authed,
      redirectToLogin,
    });

    await router.push("/");
    expect(router.currentRoute.value.path).toBe("/");
    expect(redirectToLogin).not.toHaveBeenCalled();

    await router.push("/app/admin?tab=versions");
    expect(redirectToLogin).toHaveBeenCalledWith(
      "/login.html?redirect=%2Fapp%2Fadmin%3Ftab%3Dversions",
    );
    expect(router.currentRoute.value.path).toBe("/");

    authed = true;
    await router.push("/app/admin?tab=versions");
    expect(router.currentRoute.value.fullPath).toBe("/app/admin?tab=versions");
  });
});
