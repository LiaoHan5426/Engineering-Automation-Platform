import type { ConfigEnv, UserConfig } from "vite-plus";

export type ProjectType = "application" | "auto" | "library";

export interface ApplicationOptions {
  /**
   * HTML entries relative to the project root; `*` globs or `{ outputName: "src/.../index.html" }`
   * alias maps are allowed. Omit for a single-entry application served from `index.html`.
   * @example ["index.html", "login.html"]
   * @example { index: "index.html", login: "src/login/index.html" }
   */
  pages?: readonly string[] | Record<string, string>;
  /** Inject lightweight inline-CSS initial loading placeholder into `#app`. */
  appLoading?: boolean | { title?: string; exclude?: readonly string[] };
  /** Inject build version and timestamp meta tag into HTML `<head>`. */
  injectMetadata?: boolean | { version?: string; buildTime?: string };
  /** Package built output directory into a `.zip` archive after build. */
  archiver?: boolean | { name?: string; outputDir?: string };
}

export interface LibraryOptions {
  /** Environment for the package's own unit tests. @default "jsdom" */
  testEnvironment?: "jsdom" | "node";
}

export type FederationSharedInput =
  | readonly string[]
  | Record<string, { singleton?: boolean; requiredVersion?: string; eager?: boolean }>;

export interface PortalFederationOptions {
  /** MF host name (valid JS identifier), e.g. "eap_portal". */
  name: string;
  /** Additional shared packages merged on top of `vue`, `vue-router`, `pinia`. */
  shared?: FederationSharedInput;
}

export interface ModuleFederationOptions {
  /** MF remote name (valid JS identifier), e.g. "eap_console". */
  name: string;
  /** Exposed module map, e.g. `{ "./entry": "./src/entry.ts" }`. */
  exposes: Record<string, string>;
  /** Remote entry filename. @default "remoteEntry.js" */
  filename?: string;
  /** Additional shared packages merged on top of `vue`, `vue-router`, `pinia`. */
  shared?: FederationSharedInput;
}

type MaybePromise<T> = Promise<T> | T;

export type DefineApplicationOptions = (env: ConfigEnv) => MaybePromise<{
  application?: ApplicationOptions;
  vite?: UserConfig;
}>;

export type DefineLibraryOptions = (env: ConfigEnv) => MaybePromise<{
  library?: LibraryOptions;
  vite?: UserConfig;
}>;

export type DefinePortalOptions = (env: ConfigEnv) => MaybePromise<{
  application?: ApplicationOptions;
  federation: PortalFederationOptions;
  vite?: UserConfig;
}>;

export type DefineModuleOptions = (env: ConfigEnv) => MaybePromise<{
  application?: ApplicationOptions;
  federation: ModuleFederationOptions;
  vite?: UserConfig;
}>;

export type DefineConfig = (env: ConfigEnv) => MaybePromise<{
  application?: ApplicationOptions;
  library?: LibraryOptions;
  vite?: UserConfig;
}>;
