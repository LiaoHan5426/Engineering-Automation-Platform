import { existsSync } from "node:fs";
import { join } from "node:path";
import { federation } from "@module-federation/vite";
import { mergeConfig } from "vite-plus";
import type { ConfigEnv, UserConfig, ViteUserConfigFnPromise } from "vite-plus";
import type {
  ApplicationOptions,
  DefineModuleOptions,
  DefinePortalOptions,
  FederationSharedInput,
} from "../typing.ts";
import { buildApplicationConfig, resolveProjectRoot } from "./application.ts";

export const EAP_SHARED_PACKAGES = [
  "vue",
  "vue-router",
  "pinia",
  "@eap/ui",
  "@eap/layout",
  "@eap/theme",
  "@eap/preferences",
  "@eap/stores",
  "@eap/access",
  "@eap/api-client",
  "@eap/transport",
] as const;

const MF_NAME_PATTERN = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

type SharedRecord = Record<
  string,
  { singleton?: boolean; requiredVersion?: string; eager?: boolean }
>;

function assertFederationName(name: string): void {
  if (!MF_NAME_PATTERN.test(name)) {
    throw new Error(
      `MF name must be a valid JS identifier (${MF_NAME_PATTERN.source}), received "${name}"`,
    );
  }
}

function normalizeShared(extra?: FederationSharedInput): SharedRecord {
  const result: SharedRecord = {};
  for (const pkg of EAP_SHARED_PACKAGES) {
    result[pkg] = { singleton: true };
  }
  if (!extra) return result;
  if (Array.isArray(extra)) {
    for (const pkg of extra) {
      result[pkg] = { singleton: true };
    }
    return result;
  }
  for (const [pkg, cfg] of Object.entries(extra)) {
    result[pkg] = { singleton: true, ...cfg };
  }
  return result;
}

function buildFederatedBaseConfig(
  env: ConfigEnv,
  application: ApplicationOptions | undefined,
  vite: UserConfig,
): UserConfig {
  return buildApplicationConfig(env, {
    ...(application === undefined ? {} : { application }),
    vite,
  });
}

/** Vite config for an EAP portal host (`portals/*`) using Module Federation runtime. */
export function definePortalConfig(userConfig: DefinePortalOptions): ViteUserConfigFnPromise {
  return async (env) => {
    const { application, federation: mf, vite = {} } = await userConfig(env);
    assertFederationName(mf.name);
    const baseConfig = buildFederatedBaseConfig(env, application, vite);
    const mfConfig: UserConfig = {
      plugins: [
        ...federation({
          name: mf.name,
          dts: false,
          remotes: {},
          shared: normalizeShared(mf.shared),
        }),
      ],
    };
    return mergeConfig(baseConfig, mfConfig) as UserConfig;
  };
}

/** Vite config for a hot-swappable EAP module (`modules/*`) exposed as a Module Federation remote. */
export function defineModuleConfig(userConfig: DefineModuleOptions): ViteUserConfigFnPromise {
  return async (env) => {
    const { application, federation: mf, vite = {} } = await userConfig(env);
    assertFederationName(mf.name);
    const root = resolveProjectRoot(vite);
    if (env.command === "build" && !existsSync(join(root, "index.html"))) {
      throw new Error(
        `MF remote module "${mf.name}" requires a placeholder index.html at "${root}" for Vite 8 / Rolldown builds`,
      );
    }
    const exposedKeys = Object.keys(mf.exposes);
    if (exposedKeys.length === 0) {
      throw new Error(`MF remote module "${mf.name}" must expose at least one entry`);
    }
    for (const key of exposedKeys) {
      if (!key.startsWith("./")) {
        throw new Error(
          `MF remote module "${mf.name}" expose key must start with "./", received "${key}"`,
        );
      }
    }

    const baseConfig = buildFederatedBaseConfig(env, application, vite);
    const mfConfig: UserConfig = {
      server: { cors: true },
      preview: { cors: true },
      plugins: [
        ...federation({
          name: mf.name,
          filename: mf.filename ?? "remoteEntry.js",
          dts: false,
          exposes: mf.exposes,
          shared: normalizeShared(mf.shared),
        }),
      ],
    };
    return mergeConfig(baseConfig, mfConfig) as UserConfig;
  };
}
