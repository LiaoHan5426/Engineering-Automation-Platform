export type AppMount =
  /** Same-stack Module Federation remote module (`modules/*`). */
  | {
      kind: "remote-mf";
      /** MF remote name (valid JS identifier), e.g. "eap_console". */
      remoteName: string;
      /** Remote entry URL, e.g. "/modules/console/1.0.0/remoteEntry.js". */
      entry: string;
      /** Exposed module path, e.g. "./entry". */
      exposedModule: string;
      /** Optional version/hash tag for cache-busting and Admin display. */
      version?: string;
    }
  /** Business domain entry, standalone app, DSH workbench or external page. */
  | {
      kind: "iframe";
      /** e.g. "/domains/console/"; must not contain a hash, the hash is the in-app route. */
      entry: string;
      /** Hide instead of destroying when switching away. */
      keepAlive?: boolean;
      /** Only one instance ever exists; required for the DSH workbench (one Host connection). */
      singleton?: boolean;
      /** Whether the page performs the app-bridge handshake. */
      bridge?: boolean;
      /** iframe `allow` attribute. */
      allow?: string;
      /** iframe `sandbox` attribute; only for untrusted external pages. */
      sandbox?: string;
    }
  | { kind: "link"; href: string; target?: "_blank" | "popup" };

export interface AppManifest {
  id: string;
  title: string;
  icon?: string;
  source: "module" | "app" | "domain" | "dsh" | "external";
  mount: AppMount;
  /** Permission code required to see and open the app. */
  permission?: string;
}

export interface MenuItem {
  id: string;
  title: string;
  icon?: string;
  appId?: string;
  /** Route inside the app, e.g. "/users/list". */
  path?: string;
  children?: MenuItem[];
}

export interface RemoteModuleRoute {
  path: string;
  name?: string;
  component: unknown;
  meta?: Record<string, unknown>;
  children?: RemoteModuleRoute[];
}

export interface RemoteModuleContext {
  appId: string;
  basePath: string;
}

/** Shared TypeScript contract implemented by each remote module entry and consumed by portals. */
export interface RemoteModuleEntry {
  id: string;
  routes: readonly RemoteModuleRoute[];
  menus?: readonly MenuItem[];
  setup?: (ctx: RemoteModuleContext) => void | Promise<void>;
}
