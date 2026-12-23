export type AppMount =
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
  source: "app" | "domain" | "dsh" | "external";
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
