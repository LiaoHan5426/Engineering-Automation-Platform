import { globSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { FRONTEND_ROOT } from "../src/paths.ts";
import { versionPlan } from "../src/version-plan.ts";

test("official app-boot accepts local catalog peers only on their planned runtime", () => {
  const load = createRequire(join(FRONTEND_ROOT, "dsh-packages/experimental/cua/package.json"));
  const { evaluatePluginCompatibility: check, getDshRuntimeVersion } = load(
    "@deepseek-ai/dsh-app-boot",
  );
  const current = getDshRuntimeVersion();
  const next = "999.0.0";
  const files = globSync("dsh-packages/*/*/package.json", { cwd: FRONTEND_ROOT }).map((f) =>
    f.replaceAll("\\", "/"),
  );
  const manifests = files.map((file) => ({
    file,
    pkg: JSON.parse(readFileSync(join(FRONTEND_ROOT, file), "utf8")),
  }));
  const peers = manifests.filter(({ pkg }) =>
    Object.entries(pkg.peerDependencies ?? {}).some(
      ([name, spec]) => /^@deepseek-ai\/dsh(?:-|$)/.test(name) && spec === "catalog:dsh",
    ),
  );
  expect(peers.length).toBeGreaterThan(0);
  expect(peers.filter(({ pkg }) => check(pkg)).map((p) => p.file)).toEqual([]);
  const plan = versionPlan(FRONTEND_ROOT, current, next, {
    migrationManifest: "migration-manifest.json",
  });
  for (const { file, pkg } of peers) {
    expect(check(pkg, {}, next)?.exempted).toBe(false);
    const updated = JSON.parse(plan.get(file)!);
    expect(updated.peerDependencies).toEqual(pkg.peerDependencies);
    expect(check(updated, {}, next)).toBeUndefined();
    expect(check(updated)?.exempted).toBe(false);
  }
});
