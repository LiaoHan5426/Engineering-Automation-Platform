import { readFile, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite-plus";
import vue from "@vitejs/plugin-vue";
import { clientBuildEnvironmentDefines } from "@eap/dsh-pack/client-build-environment";
import { productWebBundleIsolation } from "./product-isolation.ts";
import { katexWoff2Fonts } from "./katex-fonts.ts";

const src = (rel: string): string => fileURLToPath(new URL(rel, import.meta.url));
const STANDALONE_ERROR =
  "apps/web is not a standalone application: bare Vite cannot inject window.__DSH_BOOT__. " +
  "From a repository checkout, run `pnpm dsh web`; an installed package uses `dsh web`. " +
  "For client-plugin HMR, run `pnpm run dev:web`, which starts `dsh web` and the rebuild watchers together.";
const DEFAULT_CLIENT_TITLE = "DSH Local Build";

/** Escape build-time text before placing it in the HTML title element. */
function escapeHtmlText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Project the public build title into the initial HTML document. */
function clientDocumentTitle(): Plugin {
  const title = escapeHtmlText(process.env.DSH_CLIENT_TITLE ?? DEFAULT_CLIENT_TITLE);
  return {
    name: "dsh-client-document-title",
    transformIndexHtml(html) {
      return html.replace("<title>DSH Local Build</title>", `<title>${title}</title>`);
    },
  };
}

/** Keep the redistribution license beside the bundled brand font. */
function brandFontLicense(): Plugin {
  return {
    name: "dsh-brand-font-license",
    async generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "assets/fonts/Montserrat-OFL.txt",
        source: await readFile(src("./src/assets/Montserrat-OFL.txt")),
      });
    },
  };
}

const DEV_HOST_ORIGIN = process.env.DSH_WEB_DEV_HOST?.trim();
const DEV_HOST_TOKEN = process.env.DSH_WEB_DEV_TOKEN?.trim();

/** Fail before a Vite dev or preview server can expose the boot-manifest-free shell. */
function rejectStandaloneServe(): Plugin {
  return {
    name: "dsh-reject-standalone-web-serve",
    config(_config, env) {
      if (env.command === "serve" && (DEV_HOST_ORIGIN === undefined || DEV_HOST_ORIGIN === "")) {
        throw new Error(STANDALONE_ERROR);
      }
    },
  };
}

/** Extract rendered `<head>` and `<body>` injections from the Host's `/__dsh_dev_index__` stub. */
function extractHostInjections(hostHtml: string): { head: string; body: string } {
  const headMatch = /<head(?:\s[^>]*)?>([\s\S]*?)<\/head>/iu.exec(hostHtml);
  const bodyMatch = /<body(?:\s[^>]*)?>([\s\S]*?)<\/body>/iu.exec(hostHtml);
  return {
    head: headMatch?.[1] ?? "",
    body: bodyMatch?.[1] ?? "",
  };
}

/** Splice Host `<head>` and `<body>` injections into Vite-transformed `index.html`. */
function spliceHostInjections(viteHtml: string, head: string, body: string): string {
  let out = viteHtml;
  if (head !== "") {
    out = out.replace(/<head(?:\s[^>]*)?>/iu, (open) => `${open}${head}`);
  }
  if (body !== "") {
    out = out.replace(/<body(?:\s[^>]*)?>/iu, (open) => `${open}${body}`);
  }
  return out;
}

/** Forward `/__dsh_dev_index__` and `/?token=...` auth exchanges to the running `dsh web` Host. */
function dshDevHostBridge(hostOrigin: string): Plugin {
  return {
    name: "dsh-dev-host-bridge",
    apply: "serve",
    configureServer(server) {
      if (DEV_HOST_TOKEN !== undefined && DEV_HOST_TOKEN !== "") {
        const origPrintUrls = server.printUrls.bind(server);
        server.printUrls = () => {
          if (server.resolvedUrls !== null) {
            const withToken = (url: string) =>
              url.includes("?") ? url : `${url}?token=${DEV_HOST_TOKEN}`;
            server.resolvedUrls.local = server.resolvedUrls.local.map(withToken);
            server.resolvedUrls.network = server.resolvedUrls.network.map(withToken);
          }
          origPrintUrls();
        };
      }
      server.middlewares.use(async (req, res, next) => {
        const method = req.method ?? "GET";
        if (method !== "GET" && method !== "HEAD") {
          next();
          return;
        }
        const url = new URL(req.url ?? "/", "http://dsh.invalid");
        const forwardHeaders: Record<string, string> = {};
        if (typeof req.headers.host === "string") forwardHeaders.host = req.headers.host;
        if (typeof req.headers.cookie === "string") forwardHeaders.cookie = req.headers.cookie;
        if (typeof req.headers.authorization === "string") {
          forwardHeaders.authorization = req.headers.authorization;
        }

        const proxyHostGet = (pathAndQuery: string) =>
          new Promise<{
            status: number;
            headers: Record<string, string | string[] | undefined>;
            body: Buffer;
          }>((resolveProxy, rejectProxy) => {
            const targetUrl = new URL(pathAndQuery, hostOrigin);
            const proxyReq = httpRequest(
              targetUrl,
              { method: "GET", headers: forwardHeaders },
              (proxyRes) => {
                const chunks: Buffer[] = [];
                proxyRes.on("data", (chunk: Buffer) => chunks.push(chunk));
                proxyRes.on("end", () => {
                  resolveProxy({
                    status: proxyRes.statusCode ?? 500,
                    headers: proxyRes.headers,
                    body: Buffer.concat(chunks),
                  });
                });
              },
            );
            proxyReq.on("error", rejectProxy);
            proxyReq.end();
          });

        const copyUpstreamHeaders = (
          upstreamHeaders: Record<string, string | string[] | undefined>,
        ) => {
          for (const [key, value] of Object.entries(upstreamHeaders)) {
            const lower = key.toLowerCase();
            if (lower === "set-cookie" || lower === "content-length" || value === undefined)
              continue;
            res.setHeader(key, value);
          }
          const setCookies = upstreamHeaders["set-cookie"];
          if (setCookies !== undefined) res.setHeader("set-cookie", setCookies);
        };

        if (url.pathname === "/" && url.searchParams.has("token")) {
          try {
            const upstream = await proxyHostGet(`${url.pathname}${url.search}`);
            copyUpstreamHeaders(upstream.headers);
            res.statusCode = upstream.status;
            res.end(method === "HEAD" ? Buffer.alloc(0) : upstream.body);
          } catch (error) {
            next(error);
          }
          return;
        }

        if (url.pathname !== "/" && url.pathname !== "/index.html") {
          next();
          return;
        }

        try {
          const upstream = await proxyHostGet("/__dsh_dev_index__");
          if (upstream.status !== 200) {
            copyUpstreamHeaders(upstream.headers);
            res.statusCode = upstream.status;
            res.end(method === "HEAD" ? Buffer.alloc(0) : upstream.body);
            return;
          }

          const hostHtml = upstream.body.toString("utf8");
          const injections = extractHostInjections(hostHtml);
          const rawHtml = await readFile(src("./index.html"), "utf8");
          const viteHtml = await server.transformIndexHtml(
            req.url ?? "/",
            rawHtml,
            req.originalUrl,
          );
          const finalHtml = spliceHostInjections(viteHtml, injections.head, injections.body);
          res.statusCode = 200;
          res.setHeader("content-type", "text/html; charset=utf-8");
          res.end(method === "HEAD" ? "" : finalHtml);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

/**
 * Emit preview.html beside index.html: the built index page with one module
 * script — the worker bootstrap entry — spliced ahead of its entry tag. Both
 * pages share every chunk; the extra tag is the only difference, so the
 * static worker deployment ships the served page verbatim plus its
 * bootstrap.
 */
function emitPreviewPage(): Plugin {
  let bootstrapFile: string | undefined;
  let write = true;
  let written = false;
  let outputDirectory = "";
  return {
    name: "dsh-emit-preview-page",
    configResolved(config) {
      write = config.build.write;
      outputDirectory = resolve(config.root, config.build.outDir);
    },
    buildStart() {
      bootstrapFile = undefined;
      written = false;
    },
    generateBundle(_options, bundle) {
      if (!write) return;
      for (const item of Object.values(bundle)) {
        if (item.type === "chunk" && item.isEntry && item.name === "bootstrap")
          bootstrapFile = item.fileName;
      }
      if (bootstrapFile === undefined)
        throw new Error("vite: preview bootstrap entry missing from the bundle");
    },
    writeBundle() {
      written = true;
    },
    async closeBundle() {
      if (!write || !written || bootstrapFile === undefined) return;
      const page = await readFile(resolve(outputDirectory, "index.html"), "utf8");
      const anchor = page.indexOf('<script type="module"');
      if (anchor === -1) throw new Error("vite: built index.html lost its module entry tag");
      const tag = `<script type="module" crossorigin src="./${bootstrapFile}"></script>`;
      await writeFile(
        resolve(outputDirectory, "preview.html"),
        `${page.slice(0, anchor)}${tag}${page.slice(anchor)}`,
      );
    },
  };
}

/**
 * Vendor-chunk membership, by exact npm package name — the heavy render
 * families (math, highlight, markdown) that change only on dependency bumps.
 * Only packages workspace code imports DIRECTLY need listing: their private
 * transitive dependencies (oniguruma machinery, character tables, …) are
 * imported solely by these and rollup's chunk coloring pulls them into
 * vendor automatically. A dependency shared with index-side code falls back
 * to index — a few kB of dilution, never a correctness problem. Anything not
 * listed (Vue runtime, the vendored cordis workspace, tiny helpers like
 * anser/clsx, all workspace code) stays in the default `index` chunk, so
 * editing shell code re-hashes only index and returning clients keep the
 * cached vendor chunk.
 *
 * Every member must be Vue-free. A package that
 * imports Vue must never be listed — rollup folds a module
 * shared between the entry and a manual chunk into the manual chunk, so one
 * Vue-importing member would drag the single shared Vue runtime into
 * vendor. The Vue side of markdown/math rendering is workspace code and
 * rides index.
 */
const VENDOR_PACKAGES: ReadonlySet<string> = new Set([
  // math
  "katex",
  // schema validation (shared by shell and dynamic plugins; Vue-free)
  "zod",
  // syntax highlight (@shikijs/langs is handled separately below —
  // lazy grammars must not land here)
  "shiki",
  // markdown parse pipeline (micromark/mdast; the incremental Vue renderer
  // over it is workspace code)
  "mdast-util-from-markdown",
  "mdast-util-gfm",
  "mdast-util-math",
  "micromark-core-commonmark",
  "micromark-extension-gfm",
  "micromark-extension-math",
  "micromark-factory-space",
  "micromark-util-character",
  "micromark-util-classify-character",
  "micromark-util-sanitize-uri",
  "micromark-util-symbol",
  "micromark-util-types",
]);

/**
 * Boot grammars statically imported by ui-primitives' highlight.ts
 * (`@shikijs/langs/typescript` → `dist/typescript.mjs`, etc.). They live in
 * the same package as the lazy read-card grammars, but unlike those they are
 * part of the initial load and belong in the vendor chunk; the lazy ones must
 * stay unassigned so each keeps its own on-demand chunk.
 */
const BOOT_GRAMMAR_FILES: readonly string[] = [
  "dist/typescript.mjs",
  "dist/shellscript.mjs",
  "dist/json.mjs",
];

/** Font asset extensions routed to assets/fonts/. */
const FONT_EXTENSIONS: readonly string[] = [".woff2", ".woff", ".ttf"];

/**
 * npm package name of a resolved module id: the segment after the last
 * `node_modules/`. pnpm nests the real package under an inner node_modules.
 */
function npmPackageOf(id: string): string | undefined {
  const parts = id.split("/node_modules/");
  if (parts.length === 1) return undefined;
  const [first, second] = parts[parts.length - 1].split("/");
  if (first.startsWith(".")) return undefined; // .pnpm store segment, not a package
  if (first.startsWith("@")) return second === undefined ? undefined : `${first}/${second}`;
  return first;
}

export default defineConfig({
  test: {
    // Vitest v4 compatibility: preserve mock call history.
    // Remove after tests no longer rely on calls from setup or earlier tests.
    // https://viteplus.dev/guide/vitest-v5#remove-unneeded-compatibility-settings
    // https://vitest.dev/guide/migration/#clearmocks-is-enabled-by-default
    clearMocks: false,
  },
  // Relative asset URLs: preview.html mounts the same output under any base
  // directory, and the served index resolves identically from the site root.
  base: "./",
  plugins: [
    rejectStandaloneServe(),
    ...(DEV_HOST_ORIGIN !== undefined && DEV_HOST_ORIGIN !== ""
      ? [dshDevHostBridge(DEV_HOST_ORIGIN)]
      : []),
    clientDocumentTitle(),
    brandFontLicense(),
    katexWoff2Fonts(),
    vue(),
    emitPreviewPage(),
    productWebBundleIsolation(src("../.."), src(".")),
  ],
  ...(DEV_HOST_ORIGIN !== undefined && DEV_HOST_ORIGIN !== ""
    ? {
        server: {
          proxy: {
            "/api": { target: DEV_HOST_ORIGIN, changeOrigin: false, ws: true },
            "/plugins": { target: DEV_HOST_ORIGIN, changeOrigin: false },
            "/connect": { target: DEV_HOST_ORIGIN, changeOrigin: false },
            "/open-in-app": { target: DEV_HOST_ORIGIN, changeOrigin: false },
            "/timeline": { target: DEV_HOST_ORIGIN, changeOrigin: false },
          },
        },
      }
    : {}),
  build: {
    // The worker bootstrap holds its page at top-level await; Vite's default
    // `modules` target (es2020-era) rejects that syntax.
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      input: {
        index: src("./index.html"),
        // Standalone entry, not an index.html script tag: Vite folds every
        // module tag of one page into a single synthetic entry, and only a
        // separate input keeps the shared page chunks bootstrap-free.
        bootstrap: src("./src/preview.ts"),
      },
      output: {
        // The worker-preview surface groups under dist/preview/ (the page
        // itself stays at dist/preview.html), so the published payload can
        // exclude it as one directory.
        entryFileNames(chunk): string {
          return chunk.name === "bootstrap"
            ? "preview/[name]-[hash].js"
            : "assets/[name]-[hash].js";
        },
        // Output layout: the two main chunks stay at assets/ root; lazy
        // @shikijs/langs grammar chunks group under assets/langs/; fonts
        // (all KaTeX faces referenced by vendor.css) group under
        // assets/fonts/. Sourcemaps need no arrangement: rollup writes each
        // .map next to its js and references it by bare relative filename.
        chunkFileNames(chunk): string {
          // Grammar chunks are recognized by their member modules, not the
          // facade: shared embedded-grammar chunks (e.g. html+javascript,
          // split out because php/ruby/mdx embed them) have no facade at all.
          // index and vendor are excluded by name — vendor legitimately
          // carries the three boot grammars.
          if (chunk.name === "index" || chunk.name === "vendor") return "assets/[name]-[hash].js";
          const isLangChunk = chunk.moduleIds.some((id) =>
            id.includes("/node_modules/@shikijs/langs/"),
          );
          return isLangChunk ? "assets/langs/[name]-[hash].js" : "assets/[name]-[hash].js";
        },
        assetFileNames(asset): string {
          const fileName = asset.names[0] ?? "";
          const isFont = FONT_EXTENSIONS.some((ext) => fileName.endsWith(ext));
          return isFont ? "assets/fonts/[name]-[hash][extname]" : "assets/[name]-[hash][extname]";
        },
        manualChunks(id: string): string | undefined {
          const pkg = npmPackageOf(id);
          if (pkg === undefined) return undefined; // workspace + vendored cordis: index
          if (pkg === "@shikijs/langs") {
            return BOOT_GRAMMAR_FILES.some((file) => id.endsWith(`/${file}`))
              ? "vendor"
              : undefined;
          }
          return VENDOR_PACKAGES.has(pkg) ? "vendor" : undefined;
        },
      },
    },
  },
  worker: {
    // The preview worker rides dist/preview/ with the rest of that surface.
    rollupOptions: { output: { entryFileNames: "preview/[name]-[hash].js" } },
  },
  resolve: {
    // Resolve every Vue import from this shell so static libraries and dynamic
    // plugins share component, reactive scope, and renderer identities.
    dedupe: ["vue", "@vue/runtime-core", "@vue/runtime-dom", "@vue/reactivity", "@vue/shared"],
    // Workspace packages are consumed as built lib products: each resolves
    // through its own package.json exports from the importer's directory. A
    // static library's own CSS arrives as module metadata for the renderer;
    // only the third-party stylesheets it imports, such as KaTeX's, ride Vite's
    // pipeline. Plugin packages never enter this graph; they arrive as
    // runtime bundles through the client module system. The node:module alias
    // supports Loader initialization; its filesystem resolver's other Node
    // imports must stay default imports for Vite's browser-external stubs.
    // Browser boot supplies loader.internal before importing plugin entries,
    // so the filesystem resolver is never invoked in the browser.
    alias: [
      ...(DEV_HOST_ORIGIN !== undefined && DEV_HOST_ORIGIN !== ""
        ? [
            {
              find: /^@deepseek-ai\/dsh-client-web\/injections$/,
              replacement: src("../../dsh-packages/client/web/src/apply-injections.ts"),
            },
            {
              find: /^@deepseek-ai\/dsh-client-web$/,
              replacement: src("../../dsh-packages/client/web/src/index.ts"),
            },
            {
              find: /^@deepseek-ai\/dsh-client-ui-vue$/,
              replacement: src("../../dsh-packages/client/ui-vue/src/index.ts"),
            },
          ]
        : []),
      { find: /^node:module$/, replacement: src("./src/node-module-stub.ts") },
      {
        find: /^node:(?:path|fs|fs\/promises|url|timers\/promises)$/,
        replacement: src("./src/node-builtin-stub.ts"),
      },
    ],
  },
  define: {
    ...clientBuildEnvironmentDefines(process.env),
    // vendored loader internal.ts: fromInternal() probes the Node major —
    // "0.0.0" takes neither branch, returning undefined (exactly the empty
    // internal slot the shell boot fills with the client module loader).
    "process.versions.node": '"0.0.0"',
    "process.execArgv": "[]",
    // vendored loader tree.ts: import() converts drive-letter names only on win32.
    "process.platform": '"browser"',
    // vendored loader index.ts: envData falls to its default branch.
    "process.env.CORDIS_SHARED": "undefined",
  },
  run: {
    tasks: {
      build: {
        command: "vp build",
        cache: true,
      },
    },
  },
});
