/** Published PDF and spreadsheet chunks retain their bundled license notices. */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vite-plus/test";
import { pnpmCommand } from "../../../../../scripts/release/process.ts";

const packageRoot = resolve(import.meta.dirname, "..");
const bundlePath = join(packageRoot, "lib/client.js");
const pdfChunkPath = join(packageRoot, "lib/client.pdf.js");
const require = createRequire(import.meta.url);
const licenseNames = [
  "LICENSE",
  "cmaps/LICENSE",
  "standard_fonts/LICENSE_FOXIT",
  "standard_fonts/LICENSE_LIBERATION",
  "wasm/LICENSE_JBIG2",
  "wasm/LICENSE_OPENJPEG",
  "wasm/LICENSE_PDFJS_JBIG2",
  "wasm/LICENSE_PDFJS_OPENJPEG",
  "wasm/LICENSE_PDFJS_QCMS",
  "wasm/LICENSE_QCMS",
] as const;

function run(command: string, args: string[], cwd: string, timeout: number): string {
  // GNU tar interprets a Windows drive colon as a remote host; use a local filename.
  if (command === "tar" && args[0] === "-xOf") {
    const archive = resolve(cwd, args[1]!);
    cwd = dirname(archive);
    args = [args[0], basename(archive), ...args.slice(2)];
  }
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout,
  });
  expect(result.error).toBeUndefined();
  expect(result.signal, result.stderr).toBeNull();
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
}

function runPnpm(args: string[], cwd: string, timeout: number): string {
  const [command, ...prefix] = pnpmCommand();
  return run(command, [...prefix, ...args], cwd, timeout);
}

describe("published document preview licenses", () => {
  it.skipIf(!existsSync(bundlePath))(
    "keeps bundled licenses in the packed lazy chunks",
    ({ task }) => {
      expect(existsSync(pdfChunkPath)).toBe(true);
      const output = mkdtempSync(join(tmpdir(), "dsh-document-preview-pack-"));
      try {
        const packed = JSON.parse(
          runPnpm(["pack", "--json", "--pack-destination", output], packageRoot, task.timeout),
        ) as { filename: string; files: { path: string }[] };
        expect(packed.files.map((file) => file.path)).toContain("lib/client.js");
        expect(packed.files.map((file) => file.path)).toContain("lib/client.pdf.js");
        expect(packed.files.map((file) => file.path)).toContain("lib/client.frontmatter-fields.js");
        expect(packed.files.some((file) => file.path.endsWith("pdfjs-NOTICES.txt"))).toBe(false);

        const client = run(
          "tar",
          ["-xOf", resolve(packageRoot, packed.filename), "package/lib/client.js"],
          packageRoot,
          task.timeout,
        );
        const pdf = run(
          "tar",
          ["-xOf", resolve(packageRoot, packed.filename), "package/lib/client.pdf.js"],
          packageRoot,
          task.timeout,
        );
        expect(
          [...client.matchAll(/require\.async\((["'`])(\.\/client[^"'`/]*\.js)\1\)/gu)].map(
            (match) => match[2],
          ),
        ).toEqual(["./client.frontmatter-fields.js", "./client.pdf.js", "./client.excel.js"]);
        expect(client).not.toMatch(/\brequire\((["'`])\.\/client[^"'`/]*\.js\1\)/u);
        expect(
          [...pdf.matchAll(/require\((["'`])(\.\/client[^"'`/]*\.js)\1\)/gu)].map(
            (match) => match[2],
          ),
        ).toEqual([]);
        expect(client).not.toContain("//! Bundled PDF.js license notices");
        expect(client).not.toContain("/pdfjs-dist/");
        expect(pdf).toContain("//! Bundled PDF.js license notices");
        const excel = run(
          "tar",
          ["-xOf", resolve(packageRoot, packed.filename), "package/lib/client.excel.js"],
          packageRoot,
          task.timeout,
        );
        expect(excel).not.toMatch(/\brequire\((["'`])\.\/client[^"'`/]*\.js\1\)/u);
        expect(client).not.toContain("FortuneSheet");
        expect(excel).toContain("//! Bundled spreadsheet license notices");
        expect(excel).toContain("Luckysheet 2.1.13 bundled plugin library notices");
        const pluginNotices = readFileSync(
          join(packageRoot, "licenses/Luckysheet-plugins.txt"),
          "utf8",
        ).trimEnd();
        expect(excel).toContain(
          pluginNotices
            .split("\n")
            .map((line) => `// ${line}`)
            .join("\n"),
        );
        expect(excel).toContain("Copyright (c) 2022 Suzhou Ruilisi Technology Co., Ltd");
        expect(excel).toContain("Permission is hereby granted, free of charge");
        for (const dependency of ["xlsx", "papaparse"]) {
          const root = dirname(
            require.resolve(dependency === "xlsx" ? dependency : `${dependency}/package.json`),
          );
          const license = readFileSync(join(root, "LICENSE"), "utf8").trimEnd();
          expect(excel).toContain(
            license
              .split("\n")
              .map((line) => `// ${line}`)
              .join("\n"),
          );
        }
        const frontmatter = run(
          "tar",
          [
            "-xOf",
            resolve(packageRoot, packed.filename),
            "package/lib/client.frontmatter-fields.js",
          ],
          packageRoot,
          task.timeout,
        );
        expect(frontmatter).not.toMatch(/\brequire\((["'`])\.\/client[^"'`/]*\.js\1\)/u);
        let frontmatterInitialized = false;
        runInNewContext(frontmatter, {
          window: {
            __ModuleLoader__: {
              load: (registration: {
                factory: (resolve: (specifier: string) => unknown) => {
                  FrontmatterFields: unknown;
                };
              }) => {
                const loaded = registration.factory((specifier) => {
                  if (specifier === "vue") return require(specifier);
                  throw new Error(`Unexpected browser dependency: ${specifier}`);
                });
                expect(typeof loaded.FrontmatterFields).toBe("object");
                frontmatterInitialized = true;
              },
            },
          },
        });
        expect(frontmatterInitialized).toBe(true);
        let initialized = false;
        runInNewContext(excel, {
          window: {
            __ModuleLoader__: {
              load: (registration: {
                factory: (resolve: (specifier: string) => unknown) => { ExcelBody: unknown };
              }) => {
                const loaded = registration.factory((specifier) => {
                  if (specifier === "@deepseek-ai/dsh-client-ui-primitives") return {};
                  if (specifier === "vue") return require(specifier);
                  throw new Error(`Unexpected browser dependency: ${specifier}`);
                });
                expect(typeof loaded.ExcelBody).toBe("object");
                initialized = true;
              },
            },
          },
        });
        expect(initialized).toBe(true);
        const pdfRoot = dirname(require.resolve("pdfjs-dist/package.json"));
        for (const name of licenseNames) {
          const source = readFileSync(join(pdfRoot, name), "utf8").trimEnd();
          const commented = [
            `// ${name}`,
            "// ",
            ...source.split("\n").map((line) => `// ${line}`),
          ].join("\n");
          expect(pdf, `${name} must be visible in package/lib/client.pdf.js`).toContain(commented);
        }
      } finally {
        rmSync(output, { recursive: true, force: true });
      }
    },
  );
});
