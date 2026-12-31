import type { Router } from "vue-router";

export const PORTAL_USER_STORAGE_KEY = "eap:portal:mock-user";

function readMockUser(storage?: Pick<Storage, "getItem">): string {
  try {
    return (storage ?? localStorage).getItem(PORTAL_USER_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

/** Explicit mock storage only. Never infer a session from browser storage by default. */
export function isAuthenticated(storage?: Pick<Storage, "getItem">): boolean {
  return Boolean(storage && readMockUser(storage));
}

/** No control-plane sign-in contract yet: fail closed except in the UI sandbox. */
export function createPortalAuth(
  env: { dev: boolean; mode: string; enableMsw: boolean },
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
) {
  const mock = env.dev && env.mode === "ui" && env.enableMsw;
  const currentUser = () => (mock ? readMockUser(storage) : "");
  return {
    mock,
    currentUser,
    isAuthed: () => Boolean(currentUser()),
    canAccess(permission: string) {
      if (permission === "website") return true;
      const user = currentUser();
      if (!user) return false;
      if (permission === "admin" || permission === "console") return user === "admin";
      return permission === "workspace" || permission === "workbench";
    },
    login(name: string) {
      if (!mock || !name.trim()) return false;
      try {
        (storage ?? localStorage).setItem(PORTAL_USER_STORAGE_KEY, name.trim());
        return true;
      } catch {
        return false;
      }
    },
    logout() {
      if (mock) (storage ?? localStorage).removeItem(PORTAL_USER_STORAGE_KEY);
    },
  };
}

export function resolveSafeRedirect(
  raw: string | null | undefined,
  fallback = "/app/workspace",
): string {
  if (!raw || !raw.startsWith("/app/") || raw.startsWith("//")) {
    return fallback;
  }
  return raw;
}

export function isPublicPortalPath(path: string): boolean {
  return path === "/" || path === "/app/website" || path.startsWith("/app/website/");
}

export interface AuthGuardOptions {
  isAuthed?: () => boolean;
  canAccess?: (appId: string) => boolean;
  redirectToLogin?: (loginUrl: string) => void;
}

/**
 * Installs a pre-navigation guard protecting `/app/*` routes (excluding `/app/website*`).
 * Must be registered before `installRemoteModuleGuard` so unauthenticated requests
 * redirect to `/login.html` without loading remote MF bundles.
 */
export function installAuthGuard(router: Router, options: AuthGuardOptions = {}): void {
  const checkAuthed = options.isAuthed ?? (() => false);
  const redirectToLogin =
    options.redirectToLogin ??
    ((loginUrl: string) => {
      window.location.assign(loginUrl);
    });

  router.beforeEach((to) => {
    if (isPublicPortalPath(to.path) || !/^\/app\//i.test(to.path)) {
      return true;
    }
    if (checkAuthed()) {
      if (options.canAccess && !options.canAccess(to.path.split("/")[2] ?? "")) return "/403";
      return true;
    }
    const loginUrl = `/login.html?redirect=${encodeURIComponent(to.fullPath)}`;
    redirectToLogin(loginUrl);
    return false;
  });
}
