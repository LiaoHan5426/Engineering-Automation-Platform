import { execFileSync } from "node:child_process";
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tar from "tar";
import { expect, test } from "vite-plus/test";
import { FRONTEND_ROOT } from "../src/paths.ts";
import { verifyCatalogPins, versionPlan } from "../src/version-plan.ts";

const revision = process.env.EAP_ARCHIVE_REPLAY;
test.skipIf(!revision)(
  "normalizes historical workspace release pins without changing unrelated dependencies",
  async () => {
    if (!revision || !/^[a-f0-9]{7,40}$/.test(revision))
      throw new Error("Expected frontend commit SHA");
    const root = mkdtempSync(join(tmpdir(), "version-replay-"));
    try {
      const lock = { migrationManifest: "migration-manifest.json" };
      const archive = join(root, "manifests.tar");
      execFileSync(
        "git",
        [
          "archive",
          "--format=tar",
          "-o",
          archive,
          `${revision}:frontend`,
          "--",
          "package.json",
          "**/package.json",
          "pnpm-workspace.yaml",
          lock.migrationManifest,
        ],
        { cwd: join(FRONTEND_ROOT, "..") },
      );
      await tar.x({
        file: archive,
        cwd: root,
        strict: true,
        filter: (_, entry) => entry.type === "File",
      });
      const read = (path: string) => readFileSync(join(root, path), "utf8");
      const from = JSON.parse(read("package.json")).version;
      const to = JSON.parse(readFileSync(join(FRONTEND_ROOT, "package.json"), "utf8")).version;
      const originals = new Map(
        globSync("**/package.json", { cwd: root }).map((path) => [path, read(path)]),
      );
      expect(() => verifyCatalogPins(root)).toThrow("hardcoded DSH versions");
      const plan = versionPlan(root, from, to, lock);
      for (const [path, text] of originals) expect(read(path)).toBe(text);
      for (const [path, text] of plan) writeFileSync(join(root, path), text);
      let changed = 0;
      for (const [path, text] of originals) {
        const before = JSON.parse(text),
          after = JSON.parse(read(path));
        for (const section of [
          "dependencies",
          "devDependencies",
          "peerDependencies",
          "optionalDependencies",
        ]) {
          const expected = { ...before[section] };
          for (const [name, spec] of Object.entries(expected)) {
            if (name.startsWith("@deepseek-ai/dsh-") && spec === from) {
              expected[name] = "catalog:dsh";
              changed++;
            }
          }
          expect(after[section] ?? {}).toEqual(expected);
        }
      }
      expect(changed).toBeGreaterThan(0);
      expect(() => verifyCatalogPins(root)).not.toThrow();
      expect(versionPlan(root, to, to, lock).size).toBe(0);
      process.stdout.write(
        `Version replay: ${originals.size} package manifests, ${changed} normalized pins\n`,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
