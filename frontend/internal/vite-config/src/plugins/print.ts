import type { Plugin } from "vite-plus";

export interface PrintInfoOptions {
  /** Extra label -> path entries printed after dev server starts (e.g. `{ Login: "/login.html" }`). */
  entries?: Record<string, string>;
}

/**
 * Prints configured MPA/alias entry URLs once the Vite dev server starts listening.
 */
export function vitePrintPlugin(options: PrintInfoOptions = {}): Plugin {
  const entries = options.entries ?? {};

  return {
    name: "eap:print-info",
    apply: "serve",
    configureServer(server) {
      server.httpServer?.once("listening", () => {
        const urls = server.resolvedUrls?.local ?? [];
        const base = urls[0];
        if (!base) return;
        const origin = base.endsWith("/") ? base.slice(0, -1) : base;
        for (const [label, path] of Object.entries(entries)) {
          const normalized = path.startsWith("/") ? path : `/${path}`;
          server.config.logger.info(`  ➜  ${label}: ${origin}${normalized}`);
        }
      });
    },
  };
}
