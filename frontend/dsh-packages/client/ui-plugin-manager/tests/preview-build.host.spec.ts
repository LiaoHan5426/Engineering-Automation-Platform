import { expect, test } from "vite-plus/test";
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import config, { scanOfficialPreviews } from "../vite.config.ts";

test("every client pack gets the current release preview index", () => {
  const root = join(import.meta.dirname, "../../../..");
  const index = scanOfficialPreviews(root);
  const release = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  const upstream = join(root, "../deepseek-harness/packages");
  const missing: string[] = [];
  for (const path of globSync("*/*/docs/preview*.svg", { cwd: upstream })) {
    const { name, version } = JSON.parse(
      readFileSync(join(upstream, path, "../../package.json"), "utf8"),
    );
    const locale = path.endsWith(".zh.svg") ? "zh" : "default";
    if (version === release && /[\\/]preview(?:\.zh)?\.svg$/.test(path) && !index[name]?.[locale]) {
      missing.push(path);
    }
  }
  expect(missing).toEqual([]);
  const define = { __DSH_OFFICIAL_PREVIEWS__: JSON.stringify(index) };
  expect(config).toMatchObject({ define });
  const packs = Reflect.get(config, "pack");
  expect(packs.length).toBeGreaterThan(0);
  for (const pack of packs) expect(pack).toMatchObject({ define });
});

test("plugin previews follow optional upstream packages without reusing a package-local stub cache", () => {
  expect(config).toMatchObject({ run: { tasks: { stub: { cache: false } } } });
});

test("release changes exclude stale installed and upstream previews but retain workspace artwork", () => {
  const root = mkdtempSync(join(tmpdir(), "preview-index-"));
  try {
    const frontend = join(root, "frontend");
    const add = (dir: string, name: string, version: string, art: string) => {
      const pkg = join(root, dir);
      mkdirSync(join(pkg, "docs"), { recursive: true });
      writeFileSync(join(pkg, "package.json"), JSON.stringify({ name, version }));
      writeFileSync(join(pkg, "docs", art), "");
    };
    const release = (version: string) =>
      writeFileSync(join(frontend, "package.json"), JSON.stringify({ version }));
    add("frontend/dsh-packages/new-group/local", "local", "0.1.0", "preview.svg");
    add(
      "frontend/node_modules/.pnpm/@deepseek-ai+old/node_modules/@deepseek-ai/old",
      "old",
      "1.0.0",
      "preview.svg",
    );
    release("1.0.0");
    expect(scanOfficialPreviews(frontend)).toEqual({
      local: { default: true },
      old: { default: true },
    });
    add("deepseek-harness/packages/new-group/optional", "optional", "2.0.0", "preview.zh.svg");
    expect(scanOfficialPreviews(frontend)).not.toHaveProperty("optional");
    release("2.0.0");
    expect(scanOfficialPreviews(frontend)).toEqual({
      local: { default: true },
      optional: { zh: true },
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
