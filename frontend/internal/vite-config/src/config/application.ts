import { resolve } from "node:path";
import { mergeConfig } from "vite-plus";
import type { ConfigEnv, UserConfig, ViteUserConfigFnPromise } from "vite-plus";
import { loadApplicationPlugins } from "../plugins/index.ts";
import type { ApplicationOptions, DefineApplicationOptions } from "../typing.ts";
import { loadApplicationEnv } from "../utils/env.ts";
import { resolvePageAliases, resolvePageInputs } from "../utils/pages.ts";
import { getCommonConfig } from "./common.ts";

export function resolveProjectRoot(vite: UserConfig | undefined): string {
  return vite?.root === undefined ? process.cwd() : resolve(vite.root);
}

export function buildApplicationConfig(
  env: ConfigEnv,
  options: { application?: ApplicationOptions; vite?: UserConfig },
): UserConfig {
  const { application = {}, vite = {} } = options;
  const root = resolveProjectRoot(vite);
  const envDir =
    vite.envDir === undefined || vite.envDir === false ? root : resolve(root, vite.envDir);
  const appEnv = loadApplicationEnv(env.mode, envDir);
  const input =
    application.pages === undefined ? undefined : resolvePageInputs(root, application.pages);
  const plugins = loadApplicationPlugins({
    aliases: resolvePageAliases(application.pages),
    ...(application.appLoading === undefined ? {} : { appLoading: application.appLoading }),
    ...(application.archiver === undefined ? {} : { archiver: application.archiver }),
    ...(application.injectMetadata === undefined
      ? {}
      : {
          injectMetadata:
            application.injectMetadata === true
              ? { root }
              : { root, ...application.injectMetadata },
        }),
  });

  const applicationConfig: UserConfig = {
    base: appEnv.base,
    server: {
      ...(appEnv.devHost === undefined ? {} : { host: appEnv.devHost }),
      ...(appEnv.port === undefined ? {} : { port: appEnv.port }),
      ...(appEnv.proxy === undefined ? {} : { proxy: appEnv.proxy }),
    },
    build: {
      target: "es2022",
      ...(input === undefined ? {} : { rolldownOptions: { input } }),
    },
    ...(plugins.length === 0 ? {} : { plugins }),
  };

  return mergeConfig(mergeConfig(getCommonConfig(), applicationConfig), vite) as UserConfig;
}

/** Vite config for a browser application, with optional multi-page (MPA) entries. */
export function defineApplicationConfig(
  userConfig?: DefineApplicationOptions,
): ViteUserConfigFnPromise {
  return async (env) => buildApplicationConfig(env, (await userConfig?.(env)) ?? {});
}
