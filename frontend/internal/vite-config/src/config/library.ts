import { mergeConfig } from "vite-plus";
import type { UserConfig, ViteUserConfigFnPromise } from "vite-plus";
import type { DefineLibraryOptions, LibraryOptions } from "../typing.ts";
import { getCommonConfig } from "./common.ts";

export function buildLibraryConfig(options: {
  library?: LibraryOptions;
  vite?: UserConfig;
}): UserConfig {
  const { library = {}, vite = {} } = options;

  const libraryConfig: UserConfig = {
    test: {
      environment: library.testEnvironment ?? "jsdom",
      include: ["src/**/__tests__/**/*.test.ts"],
      coverage: {
        include: ["src/**/*.{ts,vue}"],
        exclude: ["src/**/__tests__/**"],
        reportsDirectory: "./coverage",
      },
    },
  };

  return mergeConfig(mergeConfig(getCommonConfig(), libraryConfig), vite) as UserConfig;
}

/** Vite config for a workspace package consumed as source, mainly for its unit tests. */
export function defineLibraryConfig(userConfig?: DefineLibraryOptions): ViteUserConfigFnPromise {
  return async (env) => buildLibraryConfig((await userConfig?.(env)) ?? {});
}
