import { defineConfig } from 'vite-plus'
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Rolldown, type UserConfig } from "vite-plus/pack";
import { clientBundle } from "@eap/dsh-pack/pack.client";

const bundle = clientBundle(import.meta.dirname, ["lib/types/index.js"], {
  clientBanner: (fileName) =>
    fileName.endsWith("client.pdf.js")
      ? pdfLicenseBanner()
      : fileName.endsWith("client.excel.js")
        ? excelLicenseBanner()
        : undefined,
});
const require = createRequire(import.meta.url);
const workerSpecifier = "pdfjs-dist/build/pdf.worker.min.mjs?raw";
const workerModule = "\0dsh-pdf-worker.mjs";

/** Spreadsheet parsers, formatter, and isolated display engine notices. */
function excelLicenseBanner(): string {
  const fortune = readFileSync(join(import.meta.dirname, "licenses/FortuneSheet.txt"), "utf8");
  const excel = readFileSync(
    join(dirname(require.resolve("exceljs/package.json")), "LICENSE"),
    "utf8",
  );
  const xml = readFileSync(
    join(dirname(dirname(require.resolve("fast-xml-parser"))), "LICENSE"),
    "utf8",
  );
  const csv = readFileSync(
    join(dirname(require.resolve("papaparse/package.json")), "LICENSE"),
    "utf8",
  );
  const zip = readFileSync(
    join(dirname(require.resolve("fflate/package.json")), "LICENSE"),
    "utf8",
  );
  const xlsRoot = dirname(require.resolve("xlsx"));
  const xls = readdirSync(xlsRoot)
    .filter((name) => /^(LICENSE|NOTICE)(\.|$)/u.test(name))
    .sort()
    .map((name) => readFileSync(join(xlsRoot, name), "utf8"))
    .join("\n");
  const luckysheetRoot = dirname(require.resolve("luckysheet/package.json"));
  const luckysheet = readFileSync(join(luckysheetRoot, "LICENSE"), "utf8");
  const plugins = readFileSync(
    join(import.meta.dirname, "licenses/Luckysheet-plugins.txt"),
    "utf8",
  );
  const engineRequire = createRequire(join(luckysheetRoot, "package.json"));
  const engineDependencies = ["jquery", "pako", "dayjs", "numeral", "flatpickr", "@babel/runtime"]
    .map((name) => {
      const root = dirname(engineRequire.resolve(`${name}/package.json`));
      return `${name}\n${readdirSync(root)
        .filter((file) => /^(?:LICENSE|NOTICE)(?:\.|$)/iu.test(file))
        .sort()
        .map((file) => readFileSync(join(root, file), "utf8"))
        .join("\n")}`;
    })
    .join("\n");
  return [
    "//! Bundled spreadsheet license notices",
    ...`${fortune}\n${luckysheet}\n${plugins}\n${engineDependencies}\n${excel}\n${xml}\n${csv}\n${zip}\n${xls}`
      .trimEnd()
      .split("\n")
      .map((line) => `// ${line}`),
  ].join("\n");
}

/** License files for PDF.js and the data embedded beside its runtime. */
function pdfLicenseFiles(root: string): string[] {
  return [
    "LICENSE",
    ...["cmaps", "standard_fonts", "wasm"].flatMap((directory) =>
      readdirSync(join(root, directory))
        .filter((name) => name.startsWith("LICENSE"))
        .sort()
        .map((name) => `${directory}/${name}`),
    ),
  ];
}

/** Keep every bundled PDF.js license visible in the published client artifact. */
function pdfLicenseBanner(): string {
  const root = dirname(require.resolve("pdfjs-dist/package.json"));
  const notice = pdfLicenseFiles(root)
    .map((name) => `${name}\n\n${readFileSync(join(root, name), "utf8").trimEnd()}`)
    .join("\n\n");
  return [
    "//! Bundled PDF.js license notices",
    ...notice.split("\n").map((line) => `// ${line}`),
  ].join("\n");
}

/** Keep font mappings and image decoders in the same artifact as their PDF.js runtime. */
function pdfAssets(): string {
  const root = dirname(require.resolve("pdfjs-dist/package.json"));
  return JSON.stringify(
    Object.fromEntries(
      [
        ["cMapUrl", "cmaps"],
        ["standardFontDataUrl", "standard_fonts"],
        ["wasmUrl", "wasm"],
      ].map(([kind, directory]) => [
        kind,
        Object.fromEntries(
          readdirSync(join(root, directory!))
            .filter((name) => !name.startsWith("LICENSE"))
            .sort()
            .map((name) => [name, readFileSync(join(root, directory!, name)).toString("base64")]),
        ),
      ]),
    ),
  );
}

/** The dynamic client factory has no module URL from which to resolve a Worker file. */
const pdfWorker: NonNullable<UserConfig["plugins"]> = [
  {
    name: "dsh-pdf-worker-source",
    resolveId(source) {
      return source === workerSpecifier ? workerModule : null;
    },
    load(id) {
      if (id !== workerModule) return null;
      const path = require.resolve("pdfjs-dist/build/pdf.worker.min.mjs");
      this.addWatchFile(path);
      return `export default ${JSON.stringify(readFileSync(path, "utf8"))};`;
    },
  },
];

/** Embed a self-contained browser parser without giving it a loader-module dependency. */
const excelWorker: NonNullable<UserConfig["plugins"]> = [
  {
    name: "dsh-excel-worker-source",
    resolveId(source) {
      return source === "./worker.ts?raw" ? "\0dsh-excel-worker-source" : null;
    },
    async load(id) {
      if (id !== "\0dsh-excel-worker-source") return null;
      const parent = this;
      const worker = await Rolldown.rolldown({
        input: join(import.meta.dirname, "src/client/excel/worker.ts"),
        platform: "browser",
        resolve: { mainFields: ["browser", "module", "main"], aliasFields: [["browser"]] },
        transform: { define: { "process.env.NODE_ENV": JSON.stringify("production") } },
        plugins: [
          {
            name: "dsh-excel-worker-dependencies",
            async resolveId(source, importer) {
              // The outer build's license analysis must also see imports embedded in Worker text.
              if (importer?.startsWith(join(import.meta.dirname, "src")) && !source.startsWith("."))
                await parent.resolve(source, importer);
              return null;
            },
          },
        ],
      });
      try {
        const result = await worker.generate({ format: "iife", minify: true });
        const chunk = result.output[0];
        if (chunk?.type !== "chunk")
          throw new Error("Excel parser did not emit a JavaScript chunk");
        for (const path of Object.keys(chunk.modules)) this.addWatchFile(path);
        return `export default ${JSON.stringify(chunk.code)};`;
      } finally {
        await worker.close();
      }
    },
  },
];

/**
 * Pinned readonly engine corrections, before any worksheet text reaches an HTML sink.
 * Formula and literal display use text nodes; only the two clipboard cell values are escaped.
 * Grid data, cached formula values, styles, merges and table markup are left to the engine.
 * Re-audit these upstream owners when the version, bytes or exact sink counts change.
 */
function readonlySpreadsheet(source: string): string {
  if (
    createHash("sha256").update(source).digest("hex") !==
    "2888ee69c7b80a74f0843eed4323d0ee1d8ed79dd4f78c031441ae8993c7630d"
  )
    throw Error("Pinned Luckysheet 2.1.13 source changed");
  const replace = (
    name: string,
    needle: string | RegExp,
    replacement: string | ((match: string) => string),
    count = 1,
  ): void => {
    const n =
      typeof needle === "string"
        ? source.split(needle).length - 1
        : [...source.matchAll(needle)].length;
    if (n !== count) throw Error(`${name}: expected ${count}, got ${n}`);
    source = source.replace(needle, (match) =>
      typeof replacement === "string" ? replacement : replacement(match),
    );
  };
  replace(
    "readonly text surfaces",
    /\$\("#luckysheet-(?:functionbox-cell|rich-text-editor)(?:, #luckysheet-(?:functionbox-cell|rich-text-editor))?"\)\.html\(/g,
    (match) => match.replace(".html(", ".text("),
    40,
  );
  replace(
    "literal formula generator",
    `functionHTMLGenerate:function(e){return 0==e.length||"="!=e.substr(0,1)?e:(this.functionHTMLIndex=0,'<span dir="auto" class="luckysheet-formula-text-color">=</span>'+this.functionHTML(e))}`,
    `functionHTMLGenerate:function(e){return e}`,
  );
  for (const [name, value, html] of [
    ["selection copy", "S", "C"],
    ["range HTML", "ee", "K"],
  ] as const)
    replace(
      name,
      `null==${value}&&(${value}=${value === "S" ? '""' : '" "'}),${html}+=${value}`,
      `null==${value}&&(${value}=${value === "S" ? '""' : '" "'}),${html}+=String(${value}).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")`,
    );
  replace(
    "synchronous copy cache",
    /webWorkerFlowDataCache:function\(e\)\{var t=this;try\{.*?\}\},controlHandler:function/g,
    "webWorkerFlowDataCache:function(e){this.deepCopyFlowDataState=!1,this.deepCopyFlowDataCache=$.extend(!0,[],e)},controlHandler:function",
  );
  return source;
}

/** Embed the singleton engine and every stylesheet asset inside each preview's document. */
const spreadsheetAssets: NonNullable<UserConfig["plugins"]> = [
  {
    name: "dsh-spreadsheet-preview-assets",
    resolveId(source) {
      return source === "luckysheet-preview:assets" ? "\0dsh-spreadsheet-preview-assets" : null;
    },
    async load(id) {
      if (id !== "\0dsh-spreadsheet-preview-assets") return null;
      // Declare the consumed package manifest through the bundler's dependency resolver.
      const input = await this.resolve("luckysheet/package.json", id);
      if (input === null) throw new Error("Cannot resolve bundled spreadsheet package");
      const root = dirname(require.resolve(input.id));
      const read = (path: string): Buffer => {
        this.addWatchFile(path);
        return readFileSync(path);
      };
      const manifest = JSON.parse(read(join(root, "package.json")).toString()) as {
        version: string;
      };
      if (manifest.version !== "2.1.13")
        throw new Error("Spreadsheet asset adapter requires luckysheet 2.1.13");
      const scripts = ["dist/plugins/js/plugin.js", "dist/luckysheet.umd.js"].map((path) =>
        path.endsWith("luckysheet.umd.js")
          ? readonlySpreadsheet(read(join(root, path)).toString())
          : read(join(root, path)).toString(),
      );
      const mime: Record<string, string> = {
        png: "image/png",
        ico: "image/x-icon",
        gif: "image/gif",
        svg: "image/svg+xml",
        woff: "font/woff",
        woff2: "font/woff2",
        ttf: "font/ttf",
        eot: "application/vnd.ms-fontobject",
      };
      const css = [
        "dist/plugins/plugins.css",
        "dist/plugins/css/pluginsCss.css",
        "dist/css/luckysheet.css",
        "dist/assets/iconfont/iconfont.css",
      ]
        .map((path) => {
          const file = join(root, path);
          return read(file)
            .toString()
            .replace(
              /url\(\s*(['"]?)(.*?)\1\s*\)/gu,
              (match: string, _quote: string, address: string) => {
                if (address.startsWith("data:")) return match;
                // The distributed icon sheet includes embedded fonts plus obsolete CDN fallbacks.
                if (/^(?:https?:)?\/\//u.test(address))
                  return 'url("data:application/octet-stream;base64,")';
                const bare = address.split(/[?#]/u)[0]!;
                const asset = join(dirname(file), bare);
                const extension = bare.split(".").at(-1)!;
                const type = mime[extension];
                if (type === undefined)
                  throw new Error(`Unsupported spreadsheet asset: ${address}`);
                return `url("data:${type};base64,${read(asset).toString("base64")}")`;
              },
            );
        })
        .join("\n");
      return `export const scripts = ${JSON.stringify(scripts)}; export const css = ${JSON.stringify(css)};`;
    },
  },
];

/** Apply browser resolution after an existing static or asynchronous input customization. */
function spreadsheetInputOptions(
  configured: UserConfig["inputOptions"],
): NonNullable<UserConfig["inputOptions"]> {
  const resolve = (input: Rolldown.InputOptions | void | null): Rolldown.InputOptions => ({
    ...input,
    resolve: {
      ...input?.resolve,
      mainFields: ["browser", "module", "main"],
      aliasFields: [["browser"]],
    },
  });
  return typeof configured === "function"
    ? async (input, format, context) => resolve(await configured(input, format, context))
    : resolve(configured);
}

export default defineConfig(() => ({
  pack: ((options: Parameters<typeof bundle>[0]): UserConfig[] =>
  bundle(options).map((config) =>
    config.name?.endsWith("/client") === true
      ? {
          ...config,
          inputOptions: spreadsheetInputOptions(config.inputOptions),
          plugins: [config.plugins, pdfWorker, excelWorker, spreadsheetAssets],
          define: { ...config.define, __DSH_PDFJS_ASSETS__: pdfAssets() },
        }
      : config,
  ))({ env: process.env }),
  run: {
    tasks: {
      stub: {
        command: "vp pack",
        cache: true,
      },
    },
  },
}))
