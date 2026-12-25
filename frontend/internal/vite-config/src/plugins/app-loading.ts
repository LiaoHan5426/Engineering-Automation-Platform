import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite-plus";

export interface AppLoadingOptions {
  /** Loading text shown before Vue mounts. @default "Loading..." */
  title?: string;
  /** HTML filename substrings to skip (e.g. `["login"]`). */
  exclude?: readonly string[];
}

const LOADING_TEMPLATE_PATH = join(
  import.meta.dirname,
  "inject-app-loading",
  "default-loading.html",
);

const THEME_INIT_SCRIPT = `(() => {
  try {
    if (location.pathname === "/" || location.pathname.startsWith("/app/website")) {
      document.documentElement.dataset.theme = "dark";
      return;
    }
    const raw = localStorage.getItem("eap:preferences");
    const theme = raw ? JSON.parse(raw)?.theme : null;
    const resolved =
      theme === "dark" ||
      (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches)
        ? "dark"
        : "light";
    document.documentElement.dataset.theme = resolved;
  } catch {}
})();`;

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/**
 * Injects a synchronous theme-init script into `<head>` and a template-based
 * loading placeholder into `<div id="app"></div>` before JS chunks finish loading.
 */
export function viteAppLoadingPlugin(options: AppLoadingOptions = {}): Plugin {
  const title = options.title ?? "Loading...";
  const exclude = options.exclude ?? [];

  return {
    name: "eap:app-loading",
    transformIndexHtml(html, ctx) {
      const target = ctx.filename ?? ctx.path ?? "";
      if (exclude.some((item) => target.includes(item))) {
        return html;
      }
      const template = readFileSync(LOADING_TEMPLATE_PATH, "utf8");
      const nextHtml = html.includes('<div id="app"></div>')
        ? html.replace(
            '<div id="app"></div>',
            `<div id="app"></div>\n${template.replace("__TITLE__", escapeHtml(title))}`,
          )
        : html;

      return {
        html: nextHtml,
        tags: [
          {
            tag: "script",
            children: THEME_INIT_SCRIPT,
            injectTo: "head-prepend",
          },
        ],
      };
    },
  };
}
