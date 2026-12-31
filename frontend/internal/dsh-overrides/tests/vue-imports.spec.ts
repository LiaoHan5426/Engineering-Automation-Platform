import { globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";
import { expect, test } from "vite-plus/test";
import { FRONTEND_ROOT } from "../src/paths.ts";

test("client imports follow the consumer's declared Vue replacements, including type imports", () => {
  const stale: string[] = [];
  const root = join(FRONTEND_ROOT, "dsh-packages");
  for (const manifest of globSync("*/*/package.json", { cwd: root })) {
    const pkg = JSON.parse(readFileSync(join(root, manifest), "utf8"));
    const deps = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.peerDependencies,
      ...pkg.optionalDependencies,
    };
    const replaced = new Set(
      Object.keys(deps)
        .filter(
          (name) => /^@deepseek-ai\/dsh-[\w-]+-vue$/.test(name) && deps[name] === "workspace:*",
        )
        .map((name) => name.slice(0, -4))
        .filter((name) => !Object.hasOwn(deps, name)),
    );
    if (!replaced.size) continue;
    const dir = dirname(manifest);
    for (const path of globSync("{src,tests}/**/*.{ts,tsx,mts,cts}", { cwd: join(root, dir) })) {
      const file = join(dir, path);
      const text = readFileSync(join(root, file), "utf8");
      if (![...replaced].some((name) => text.includes(name + "/client"))) continue;
      for (const { fileName } of ts.preProcessFile(text, true, true).importedFiles) {
        const name = fileName.split("/", 2).join("/");
        if (replaced.has(name) && fileName === `${name}/client`) stale.push(`${file}: ${fileName}`);
      }
    }
  }
  expect(stale).toEqual([]);
}, 30000);
