import type { ConfigEnv, UserConfig } from "vite-plus";

export type ProjectType = "application" | "auto" | "library";

export interface ApplicationOptions {
  /**
   * HTML entries relative to the project root; `*` globs are allowed.
   * Omit for a single-entry application served from `index.html`.
   * @example ["index.html", "login.html", "domains/*\/index.html"]
   */
  pages?: readonly string[];
}

export interface LibraryOptions {
  /** Environment for the package's own unit tests. @default "jsdom" */
  testEnvironment?: "jsdom" | "node";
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

export type DefineConfig = (env: ConfigEnv) => MaybePromise<{
  application?: ApplicationOptions;
  library?: LibraryOptions;
  vite?: UserConfig;
}>;
