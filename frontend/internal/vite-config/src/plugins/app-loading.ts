import type { Plugin } from "vite-plus";

export interface AppLoadingOptions {
  /** Loading text shown before Vue mounts. @default "Loading..." */
  title?: string;
  /** HTML filename substrings to skip (e.g. `["login"]`). */
  exclude?: readonly string[];
}

function buildLoadingMarkup(title: string): string {
  const safeTitle = title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<div id="app"><style>.eap-boot-loading{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;gap:12px;font-family:system-ui,-apple-system,sans-serif;color:#475569}.eap-boot-spinner{width:28px;height:28px;border:3px solid #e2e8f0;border-top-color:#2563eb;border-radius:50%;animation:eap-spin .7s linear infinite}@keyframes eap-spin{to{transform:rotate(360deg)}}</style><div class="eap-boot-loading"><div class="eap-boot-spinner"></div><span>${safeTitle}</span></div></div>`;
}

/**
 * Injects a lightweight inline-CSS loading placeholder into `<div id="app"></div>`
 * so the browser paints immediately before JS chunks finish loading.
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
      if (!html.includes('<div id="app"></div>')) {
        return html;
      }
      return html.replace('<div id="app"></div>', buildLoadingMarkup(title));
    },
  };
}
