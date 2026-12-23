import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite-plus";

export interface InjectMetadataOptions {
  /** Project root used to read `package.json` version when `version` is omitted. */
  root?: string;
  version?: string;
  buildTime?: string;
}

function readPackageVersion(root: string): string {
  const pkgPath = join(root, "package.json");
  if (!existsSync(pkgPath)) return "0.0.0";
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: unknown };
    return typeof pkg.version === "string" ? pkg.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

/**
 * Injects build version and timestamp metadata into HTML `<head>` (`meta[name="eap-build"]`).
 */
export function viteInjectMetadataPlugin(options: InjectMetadataOptions = {}): Plugin {
  const version = options.version ?? readPackageVersion(options.root ?? process.cwd());
  const buildTime = options.buildTime ?? new Date().toISOString();

  return {
    name: "eap:inject-metadata",
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: "meta",
            attrs: {
              name: "eap-build",
              content: JSON.stringify({ version, buildTime }),
            },
            injectTo: "head",
          },
        ],
      };
    },
  };
}
