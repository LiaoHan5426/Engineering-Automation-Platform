import type { Router } from "vue-router";

export const PORTAL_USER_STORAGE_KEY = "eap:portal:user";

export function isAuthenticated(storage: Pick<Storage, "getItem"> = localStorage): boolean {
  try {
    return Boolean(storage.getItem(PORTAL_USER_STORAGE_KEY)?.trim());
  } catch {
    return false;
  }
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
  redirectToLogin?: (loginUrl: string) => void;
}

/**
 * Installs a pre-navigation guard protecting `/app/*` routes (excluding `/app/website*`).
 * Must be registered before `installRemoteModuleGuard` so unauthenticated requests
 * redirect to `/login.html` without loading remote MF bundles.
 */
export function installAuthGuard(router: Router, options: AuthGuardOptions = {}): void {
  const checkAuthed = options.isAuthed ?? (() => isAuthenticated());
  const redirectToLogin =
    options.redirectToLogin ??
    ((loginUrl: string) => {
      window.location.assign(loginUrl);
    });

  router.beforeEach((to) => {
    if (isPublicPortalPath(to.path) || !to.path.startsWith("/app/")) {
      return true;
    }
    if (checkAuthed()) {
      return true;
    }
    const loginUrl = `/login.html?redirect=${encodeURIComponent(to.fullPath)}`;
    redirectToLogin(loginUrl);
    return false;
  });
}
