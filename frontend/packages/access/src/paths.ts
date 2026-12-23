import { assertAppId, isAppId } from "./registry.ts";

const SHELL_PREFIX = "/app/";

/** In-app routes always start with "/"; an absent path is the app root. */
export function normalizeAppPath(path: string | undefined): string {
  if (path === undefined || path === "") return "/";
  return path.startsWith("/") ? path : `/${path}`;
}

/** Shell router path for an app route: ("console", "/users") → "/app/console/users". */
export function buildShellPath(appId: string, path?: string): string {
  assertAppId(appId);
  const appPath = normalizeAppPath(path);
  return appPath === "/" ? `${SHELL_PREFIX}${appId}` : `${SHELL_PREFIX}${appId}${appPath}`;
}

export function parseShellPath(pathname: string): { appId: string; path: string } | undefined {
  if (!pathname.startsWith(SHELL_PREFIX)) return undefined;
  const rest = pathname.slice(SHELL_PREFIX.length);
  const slash = rest.indexOf("/");
  const appId = slash === -1 ? rest : rest.slice(0, slash);
  if (!isAppId(appId)) return undefined;
  return { appId, path: slash === -1 ? "/" : normalizeAppPath(rest.slice(slash + 1)) };
}

/** iframe `src` for an app entry; the in-app route travels in the hash. */
export function buildIframeSrc(entry: string, path: string | undefined): string {
  const appPath = normalizeAppPath(path);
  return appPath === "/" ? entry : `${entry}#${appPath}`;
}
