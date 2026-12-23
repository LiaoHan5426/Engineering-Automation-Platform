import type { AppRegistry } from "./registry.ts";
import { normalizeAppPath } from "./paths.ts";
import type { AppManifest, MenuItem } from "./types.ts";

export type PermissionCheck = (permission: string) => boolean;

/**
 * Return the menu tree the user may see. Leaves pointing at unknown or
 * forbidden apps are removed, and so are groups left without children.
 */
export function filterMenus(
  menus: readonly MenuItem[],
  registry: AppRegistry,
  canAccess: PermissionCheck,
): MenuItem[] {
  const result: MenuItem[] = [];
  for (const item of menus) {
    if (item.appId !== undefined) {
      const app = registry.get(item.appId);
      if (app === undefined || (app.permission !== undefined && !canAccess(app.permission)))
        continue;
    }
    if (item.children === undefined) {
      if (item.appId !== undefined) result.push({ ...item });
      continue;
    }
    const children = filterMenus(item.children, registry, canAccess);
    if (children.length > 0 || item.appId !== undefined) result.push({ ...item, children });
  }
  return result;
}

export interface MenuTarget {
  app: AppManifest;
  path: string;
}

export function resolveMenuTarget(item: MenuItem, registry: AppRegistry): MenuTarget | undefined {
  if (item.appId === undefined) return undefined;
  const app = registry.get(item.appId);
  return app === undefined ? undefined : { app, path: normalizeAppPath(item.path) };
}
