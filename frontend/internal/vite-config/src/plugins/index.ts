import type { PluginOption } from "vite-plus";
import type { PageAlias } from "../utils/pages.ts";
import { viteAppLoadingPlugin, type AppLoadingOptions } from "./app-loading.ts";
import { viteArchiverPlugin, type ArchiverOptions } from "./archiver.ts";
import { createHtmlAliasPlugin } from "./html-alias.ts";
import { viteInjectMetadataPlugin, type InjectMetadataOptions } from "./inject-metadata.ts";
import { vitePrintPlugin, type PrintInfoOptions } from "./print.ts";

export { viteAppLoadingPlugin, type AppLoadingOptions } from "./app-loading.ts";
export { viteArchiverPlugin, type ArchiverOptions } from "./archiver.ts";
export { createHtmlAliasPlugin } from "./html-alias.ts";
export { viteInjectMetadataPlugin, type InjectMetadataOptions } from "./inject-metadata.ts";
export { vitePrintPlugin, type PrintInfoOptions } from "./print.ts";

export interface ConditionPlugin {
  condition: boolean;
  plugins: () => PluginOption[];
}

export interface ApplicationPluginOptions {
  aliases?: readonly PageAlias[];
  appLoading?: boolean | AppLoadingOptions;
  archiver?: boolean | ArchiverOptions;
  injectMetadata?: boolean | InjectMetadataOptions;
  printInfo?: boolean | PrintInfoOptions;
}

export function loadConditionPlugins(conditionPlugins: readonly ConditionPlugin[]): PluginOption[] {
  const plugins: PluginOption[] = [];
  for (const item of conditionPlugins) {
    if (item.condition) {
      plugins.push(...item.plugins());
    }
  }
  return plugins;
}

/** Collect application-level Vite plugins enabled for the current entry config. */
export function loadApplicationPlugins(options: ApplicationPluginOptions = {}): PluginOption[] {
  const aliases = options.aliases ?? [];
  const printEntries: Record<string, string> = {};
  for (const alias of aliases) {
    printEntries[alias.outputHtml] = `/${alias.outputHtml}`;
  }

  return loadConditionPlugins([
    {
      condition: aliases.length > 0,
      plugins: () => [createHtmlAliasPlugin(aliases)],
    },
    {
      condition: Boolean(options.appLoading),
      plugins: () => [
        viteAppLoadingPlugin(typeof options.appLoading === "object" ? options.appLoading : {}),
      ],
    },
    {
      condition: options.injectMetadata === true || typeof options.injectMetadata === "object",
      plugins: () => [
        viteInjectMetadataPlugin(
          typeof options.injectMetadata === "object" ? options.injectMetadata : {},
        ),
      ],
    },
    {
      condition:
        options.printInfo === true ||
        typeof options.printInfo === "object" ||
        (options.printInfo !== false && Object.keys(printEntries).length > 0),
      plugins: () => [
        vitePrintPlugin(
          typeof options.printInfo === "object" ? options.printInfo : { entries: printEntries },
        ),
      ],
    },
    {
      condition: options.archiver === true || typeof options.archiver === "object",
      plugins: () => [
        viteArchiverPlugin(typeof options.archiver === "object" ? options.archiver : {}),
      ],
    },
  ]);
}
