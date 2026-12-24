import { describe, expect, it, vi } from "vite-plus/test";
import { createMemoryHistory, createRouter } from "vue-router";
import {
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
    ],
  });
}

describe("portal auth guard", () => {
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
