export {
  defineApplicationConfig,
  defineConfig,
  defineLibraryConfig,
  defineModuleConfig,
  definePortalConfig,
  EAP_SHARED_PACKAGES,
} from "./config/index.ts";
export { getCommonConfig } from "./config/common.ts";
export {
  createHtmlAliasPlugin,
  loadApplicationPlugins,
  loadConditionPlugins,
  viteAppLoadingPlugin,
  viteArchiverPlugin,
  viteInjectMetadataPlugin,
  vitePrintPlugin,
  type AppLoadingOptions,
  type ApplicationPluginOptions,
  type ArchiverOptions,
  type ConditionPlugin,
  type InjectMetadataOptions,
  type PrintInfoOptions,
} from "./plugins/index.ts";
export { loadApplicationEnv, type ApplicationEnv } from "./utils/env.ts";
export { resolvePageInputs } from "./utils/pages.ts";
export type * from "./typing.ts";
