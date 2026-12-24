import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ViteUserConfigFnPromise } from "vite-plus";
import type { DefineConfig, ProjectType } from "../typing.ts";
import { buildApplicationConfig, resolveProjectRoot } from "./application.ts";
import { buildLibraryConfig } from "./library.ts";

export { defineApplicationConfig } from "./application.ts";
export { defineLibraryConfig } from "./library.ts";
export { defineModuleConfig, definePortalConfig, EAP_SHARED_PACKAGES } from "./federation.ts";

/**
 * Shared Vite config entry. With `type = "auto"`, a project root containing
 * `index.html` is an application and anything else is a library; the root is
 * `vite.root` when given, otherwise the working directory.
 */
export function defineConfig(
  userConfig?: DefineConfig,
  type: ProjectType = "auto",
): ViteUserConfigFnPromise {
  return async (env) => {
    const options = (await userConfig?.(env)) ?? {};
    const projectType =
      type === "auto"
        ? existsSync(join(resolveProjectRoot(options.vite), "index.html"))
          ? "application"
          : "library"
        : type;
    return projectType === "application"
      ? buildApplicationConfig(env, options)
      : buildLibraryConfig(options);
  };
}
