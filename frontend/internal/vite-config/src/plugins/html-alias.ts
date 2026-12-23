import type { Plugin } from "vite-plus";
import type { PageAlias } from "../utils/pages.ts";

/**
 * Rewrites aliased HTML entry URLs in dev (`/${bare}`, `/${outputHtml}` -> `/${sourceHtml}`)
 * and emits them at their alias path in production builds (`dist/${outputHtml}`).
 */
export function createHtmlAliasPlugin(aliases: readonly PageAlias[]): Plugin {
  const devRewrites = new Map<string, string>();
  const buildRenames = new Map<string, string>();
  for (const { outputHtml, sourceHtml } of aliases) {
    const bare = outputHtml.slice(0, -".html".length);
    devRewrites.set(`/${outputHtml}`, `/${sourceHtml}`);
    devRewrites.set(`/${bare}`, `/${sourceHtml}`);
    buildRenames.set(sourceHtml, outputHtml);
  }

  return {
    name: "eap:html-page-aliases",
    enforce: "post",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url) {
          const qIndex = req.url.indexOf("?");
          const pathname = qIndex === -1 ? req.url : req.url.slice(0, qIndex);
          const target = devRewrites.get(pathname);
          if (target) {
            req.url = qIndex === -1 ? target : `${target}${req.url.slice(qIndex)}`;
          }
        }
        next();
      });
    },
    generateBundle(_options, bundle) {
      for (const [sourceHtml, outputHtml] of buildRenames) {
        const asset = bundle[sourceHtml];
        if (asset && asset.type === "asset") {
          delete bundle[sourceHtml];
          this.emitFile({
            type: "asset",
            fileName: outputHtml,
            source: asset.source,
          });
        }
      }
    },
  };
}
