import { expect, test } from "vite-plus/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { FRONTEND_ROOT, TARBALLS_DIR } from "../src/paths.ts";
import { tarballPolicy, assertArchiveSet } from "../src/policy.ts";
import { dshPackageGroups } from "@eap/node-utils";
import { parse } from "yaml";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

test("retired workflow UI has no active alias, slot catalog entry or browser fixture", () => {
  for (const path of [
    "internal/tsconfig/base.json",
    "dsh-packages/extensions/cordis-client-runner/src/client/slot-catalog.ts",
    "apps/web/tests/focus-rings.e2e.ts",
  ]) {
    const source = readFileSync(join(FRONTEND_ROOT, path), "utf8");
    expect(source.includes("ui-workflow-run")).toBe(false);
  }
});

test("a new DSH group is included by both workspace declarations and runtime discovery", () => {
  const root = mkdtempSync(join(tmpdir(), "group-discovery-"));
  try {
    for (const group of ["new-group", "node_modules", ".cache"]) {
      const pkg = join(root, "dsh-packages", group, "feature");
      mkdirSync(pkg, { recursive: true });
      writeFileSync(join(pkg, "package.json"), "{}");
    }
    expect(dshPackageGroups(root)).toEqual(["new-group"]);
    const workspace = parse(readFileSync(join(FRONTEND_ROOT, "pnpm-workspace.yaml"), "utf8"));
    const manifest = JSON.parse(readFileSync(join(FRONTEND_ROOT, "package.json"), "utf8"));
    expect(workspace.packages).toContain("dsh-packages/*/*");
    expect(manifest.workspaces).toEqual(workspace.packages);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const checkArchive = (entries: string[]) => assertArchiveSet(entries, "1.0.0");

test("migration rejects incomplete, unowned and partially upgraded archive sets", () => {
  const files = tarballPolicy().map((item) => `${item.slug}-1.0.0.tgz`);
  expect(() => checkArchive([...files, "README.md"])).not.toThrow();
  expect(() => checkArchive([])).toThrow("missing");
  expect(() => checkArchive(files.slice(1))).toThrow(files[0]!);
  expect(() => checkArchive([...files, "unknown-1.0.0.tgz"])).toThrow("unknown-1.0.0.tgz");
  const next = files[0]!.replace("1.0.0", "2.0.0");
  expect(() => checkArchive([...files, next])).toThrow(next);
});

test("each shipped override has one migration strategy and a matching archive", () => {
  const { version } = JSON.parse(readFileSync(join(FRONTEND_ROOT, "package.json"), "utf8"));
  const policy = tarballPolicy();
  expect(policy.map((item) => `${item.slug}-${version}.tgz`).toSorted()).toEqual(
    readdirSync(TARBALLS_DIR)
      .filter((f) => f.endsWith(".tgz"))
      .toSorted(),
  );
  expect(policy.filter((item) => item.mode === "hybrid").map((item) => item.name)).toEqual([
    "@deepseek-ai/dsh-client-ui-session-status",
    "@deepseek-ai/dsh-client-ui-settings",
  ]);
  expect(policy.filter((item) => item.mode === "static").map((item) => item.name)).toEqual([
    "@deepseek-ai/dsh-client-modules",
  ]);
});
