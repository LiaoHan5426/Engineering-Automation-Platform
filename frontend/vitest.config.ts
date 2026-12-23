import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runInThisContext } from "node:vm";
import { standardDecoratorPlugin } from "./vitest.shared.ts";
import ts from "typescript";
import { defineConfig, type Plugin } from "vite-plus";

function dshTsconfigPathsPlugin(): Plugin {
  const rootDir = import.meta.dirname;
  const basePath = resolve(rootDir, "internal/tsconfig/base.json");
  const { config } = ts.readConfigFile(basePath, (p) => readFileSync(p, "utf8"));
  const paths: Record<string, string[]> = config?.compilerOptions?.paths ?? {};
  const exact = new Map<string, string>();
  const prefixes: { prefix: string; targetDir: string }[] = [];
  for (const [key, targets] of Object.entries(paths)) {
    const rawTarget = targets?.[0];
    if (
      !rawTarget ||
      (!rawTarget.startsWith("./dsh-packages/") && !rawTarget.startsWith("./packages/"))
    )
      continue;
    const absTarget = resolve(rootDir, rawTarget);
    if (key.endsWith("/*")) {
      prefixes.push({ prefix: key.slice(0, -1), targetDir: absTarget.slice(0, -1) });
    } else if (existsSync(absTarget)) {
      exact.set(key, absTarget);
    }
  }
  return {
    name: "dsh-tsconfig-paths",
    enforce: "pre",
    resolveId(source) {
      if (source === "electron") return "\0electron";
      if (source === "luckysheet-preview:assets") return "\0luckysheet-preview:assets";
      const hit = exact.get(source);
      if (hit) return hit;
      for (const { prefix, targetDir } of prefixes) {
        if (source.startsWith(prefix)) {
          const candidate = resolve(targetDir, source.slice(prefix.length));
          if (existsSync(candidate)) return candidate;
        }
      }
      return null;
    },
    load(id) {
      if (id === "\0electron") {
        return "export default {}; export const ipcRenderer = {}; export const contextBridge = {}; export const webUtils = {};";
      }
      if (id === "\0luckysheet-preview:assets") {
        return "export const css = ''; export const scripts = [];";
      }
      return null;
    },
  };
}

/**
 * Evaluate upstream `@deepseek-ai/dsh-*` `lib/client.js` closure-factory bundles
 * in Vitest by capturing `window.__ModuleLoader__.load({ factory })` and
 * re-exporting its returned module object as ESM.
 */
function extractExportsFallback(source: string): string[] {
  const names = new Set<string>();
  for (const m of source.matchAll(/\bexports\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/g)) {
    if (m[1] && m[1] !== "default" && m[1] !== "__esModule") names.add(m[1]);
  }
  for (const m of source.matchAll(/__export\(\w+,\s*\{([^}]+)\}\)/g)) {
    for (const k of m[1].matchAll(/([A-Za-z_$][A-Za-z0-9_$]*)\s*:/g)) {
      if (k[1] && k[1] !== "default") names.add(k[1]);
    }
  }
  return [...names];
}

const noop = () => {};

function loadModuleLoaderSpec(req: NodeRequire, clean: string): Record<string, unknown> | null {
  const g = globalThis as Record<string, unknown> & {
    window?: unknown;
    __ModuleLoader__?: {
      load: (reg: { factory: (r: (s: string) => unknown) => Record<string, unknown> }) => void;
    };
  };
  const cache = new Map<string, unknown>();
  const stubWindow = {
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: () => true,
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    location: {
      href: "http://localhost/",
      origin: "http://localhost",
      pathname: "/",
      search: "",
      hash: "",
    },
    navigator: { language: "en-US", languages: ["en-US"], userAgent: "node" },
    document: {
      createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }),
      head: { appendChild: noop },
      body: { appendChild: noop },
      documentElement: { style: {}, dataset: {} },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: noop,
      removeEventListener: noop,
    },
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: noop,
  };
  const bridgeOverrides: Record<string, string> = {
    "@deepseek-ai/cordis": resolve(__dirname, "node_modules/@deepseek-ai/cordis/lib/index.js"),
    "@deepseek-ai/dsh-client-ui-primitives/client": resolve(
      __dirname,
      "dsh-packages/vue-ui/primitives/lib/client.js",
    ),
    "@deepseek-ai/dsh-client-ui-slots/client": resolve(
      __dirname,
      "dsh-packages/client/ui-slots/lib/client.js",
    ),
    "@deepseek-ai/dsh-client-ui-dockkit/client": resolve(
      __dirname,
      "dsh-packages/vue-ui/dockkit/lib/client.js",
    ),
  };
  const loadSpec = (fromReq: NodeRequire, spec: string): unknown => {
    let resolved = bridgeOverrides[spec];
    if (!resolved) {
      try {
        resolved = fromReq.resolve(spec);
      } catch {
        return fromReq(spec);
      }
    }
    if (cache.has(resolved)) return cache.get(resolved);
    const hadWindow = "window" in g;
    const prevWindow = g.window;
    if (!hadWindow) g.window = stubWindow;
    const prevLoader = g.__ModuleLoader__;
    let nested: { factory: (r: (s: string) => unknown) => Record<string, unknown> } | undefined;
    g.__ModuleLoader__ = {
      load(reg) {
        nested = reg;
      },
    };
    let raw: unknown;
    try {
      const code = resolved.endsWith(".js") ? readFileSync(resolved, "utf8") : "";
      if (code.includes("__ModuleLoader__")) {
        raw = runInThisContext(code, { filename: resolved });
      } else {
        delete fromReq.cache[resolved];
        raw = fromReq(resolved);
      }
    } finally {
      if (prevLoader === undefined) delete g.__ModuleLoader__;
      else g.__ModuleLoader__ = prevLoader;
      if (!hadWindow) delete g.window;
      else g.window = prevWindow;
    }
    if (nested) {
      const subReq = createRequire(resolved);
      const exportsObj: Record<string, unknown> = {};
      cache.set(resolved, exportsObj);
      const reqFn = Object.assign((s: string) => loadSpec(subReq, s), { asset: (p: string) => p });
      const out = nested.factory(reqFn);
      if (typeof out === "function" || out === null || typeof out !== "object") {
        cache.set(resolved, out);
        return out;
      }
      Object.assign(exportsObj, out);
      return exportsObj;
    }
    cache.set(resolved, raw);
    return raw;
  };
  const out = loadSpec(req, clean);
  return out && typeof out === "object" ? (out as Record<string, unknown>) : null;
}

function dshClientBundleBridge(): Plugin {
  return {
    name: "dsh-client-bundle-bridge",
    enforce: "pre",
    load(id) {
      const clean = id.split("?")[0] ?? id;
      if (!clean.endsWith("/lib/client.js") && !clean.endsWith("\\lib\\client.js")) return null;
      const source = readFileSync(clean, "utf8");
      if (!source.includes("__ModuleLoader__")) return null;
      const namedExports = (() => {
        let keys: string[] = [];
        try {
          const req = createRequire(clean);
          const out = loadModuleLoaderSpec(req, clean);
          if (out) {
            keys = Object.keys(out).filter(
              (k) => k !== "default" && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k),
            );
          }
        } catch {
          keys = extractExportsFallback(source);
        }
        if (keys.length === 0) keys = extractExportsFallback(source);
        return keys.map((k) => `export const ${k} = mod[${JSON.stringify(k)}];`).join("\n");
      })();
      const hasCordis = source.includes("@deepseek-ai/cordis");
      return `
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
${hasCordis ? 'import * as __cordis__ from "@deepseek-ai/cordis";' : ""}
const req = createRequire(${JSON.stringify(clean)});
const target = globalThis;
const cache = new Map();
const bridgeOverrides = ${JSON.stringify({
        "@deepseek-ai/cordis": resolve(__dirname, "node_modules/@deepseek-ai/cordis/lib/index.js"),
        "@deepseek-ai/dsh-client-ui-primitives/client": resolve(
          __dirname,
          "dsh-packages/vue-ui/primitives/lib/client.js",
        ),
        "@deepseek-ai/dsh-client-ui-slots/client": resolve(
          __dirname,
          "dsh-packages/client/ui-slots/lib/client.js",
        ),
        "@deepseek-ai/dsh-client-ui-dockkit/client": resolve(
          __dirname,
          "dsh-packages/vue-ui/dockkit/lib/client.js",
        ),
      })};
function loadSpec(fromReq, spec) {
  ${hasCordis ? 'if (spec === "@deepseek-ai/cordis") return __cordis__;' : ""}
  let resolved = bridgeOverrides[spec];
  if (!resolved) {
    try { resolved = fromReq.resolve(spec); } catch { return fromReq(spec); }
  }
  if (cache.has(resolved)) return cache.get(resolved);
  const hadWindow = "window" in target;
  const prevWindow = target.window;
  if (!hadWindow) target.window = target;
  const prevLoader = target.__ModuleLoader__;
  let nested;
  target.__ModuleLoader__ = { load(reg) { nested = reg; } };
  let raw;
  try {
    const code = resolved.endsWith(".js") ? readFileSync(resolved, "utf8") : "";
    if (code.includes("__ModuleLoader__")) {
      raw = runInThisContext(code, { filename: resolved });
    } else {
      delete fromReq.cache[resolved];
      raw = fromReq(resolved);
    }
  } finally {
    if (prevLoader === undefined) delete target.__ModuleLoader__;
    else target.__ModuleLoader__ = prevLoader;
    if (!hadWindow) delete target.window;
    else target.window = prevWindow;
  }
  if (nested) {
    const subReq = createRequire(resolved);
    const exportsObj = {};
    cache.set(resolved, exportsObj);
    const reqFn = Object.assign((s) => loadSpec(subReq, s), { asset: (p) => p });
    const out = nested.factory(reqFn);
    if (typeof out === "function" || out === null || typeof out !== "object") {
      cache.set(resolved, out);
      return out;
    }
    Object.assign(exportsObj, out);
    return exportsObj;
  }
  cache.set(resolved, raw);
  return raw;
}
const mod = loadSpec(req, ${JSON.stringify(clean)});
export default mod && typeof mod === "object" && "default" in mod ? mod.default : mod;
${namedExports}
`;
    },
  };
}

function dshTestImportMetaUrlPlugin(): Plugin {
  return {
    name: "dsh-test-import-meta-url",
    enforce: "pre",
    transform(code, id) {
      const clean = id.split("?")[0] ?? id;
      if (!clean.includes("/tests/") && !clean.includes("\\tests\\")) return null;
      if (!code.includes("import.meta.url")) return null;
      const urlLiteral = JSON.stringify(pathToFileURL(clean).href);
      return code.replaceAll("import.meta.url", urlLiteral);
    },
  };
}

const sharedPlugins = () => [
  dshTsconfigPathsPlugin(),
  standardDecoratorPlugin(),
  dshTestImportMetaUrlPlugin(),
  dshClientBundleBridge(),
];
const sharedResolve = {
  tsconfigPaths: false as const,
  alias: [
    {
      find: "@deepseek-ai/dsh-client-modules/client",
      replacement: fileURLToPath(import.meta.resolve("@eap/dsh-pack/vitest-client-modules-shim")),
    },
    {
      find: "@deepseek-ai/dsh-client-ui-slots/client",
      replacement: resolve(import.meta.dirname, "dsh-packages/client/ui-slots/src/client/index.ts"),
    },
    {
      find: "@deepseek-ai/dsh-client-ui-primitives/client",
      replacement: resolve(
        import.meta.dirname,
        "dsh-packages/vue-ui/primitives/src/client/index.ts",
      ),
    },
  ],
};
const sharedServer = {
  deps: {
    inline: [/@deepseek-ai[/\\]dsh-/, /[/\\]dsh-packages[/\\]/],
  },
};

export default defineConfig({
  plugins: sharedPlugins(),
  resolve: sharedResolve,
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "client",
          environment: "jsdom",
          setupFiles: ["@eap/dsh-pack/test-dom-environment"],
          server: sharedServer,
          include: [
            "dsh-packages/*/*/tests/**/*.client.spec.{ts,tsx}",
            "dsh-packages/*/*/tests/**/*.spec.tsx",
            "packages/*/tests/**/*.client.spec.{ts,tsx}",
            "packages/*/tests/**/*.spec.tsx",
          ],
          exclude: ["**/node_modules/**", "**/dist/**", "**/lib/**"],
        },
      },
      {
        extends: true,
        test: {
          name: "host",
          environment: "node",
          testTimeout: 45_000,
          server: sharedServer,
          include: [
            "dsh-packages/*/*/tests/**/*.spec.{ts,tsx}",
            "packages/*/tests/**/*.spec.{ts,tsx}",
          ],
          exclude: [
            "**/*.client.spec.{ts,tsx}",
            "**/*.spec.tsx",
            "**/node_modules/**",
            "**/dist/**",
            "**/lib/**",
          ],
        },
      },
    ],
  },
});
