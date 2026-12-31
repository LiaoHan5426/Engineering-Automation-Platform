import { execFileSync } from "node:child_process";
import { globSync } from "node:fs";
import { join } from "node:path";
import { inventory } from "./catalog-delta.ts";
import { FRONTEND_ROOT, HARNESS_DIR } from "./paths.ts";
import { tarballPolicy } from "./policy.ts";
import { readWorkspaceFile } from "./version-plan.ts";
import { verifyWebRows } from "./verify-overrides.ts";
import { readBlobs } from "./git-blobs.ts";
import { clientScript, mergeWebPatches, usesReactRuntime, webPatch } from "./web-patch.ts";

/** Match the post-build Web gate against immutable target sources before checkout. */
export function verifyTargetWeb(target: string) {
  const packages = inventory(target);
  const options = { cwd: HARNESS_DIR, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 } as const;
  const files = execFileSync("git", ["ls-tree", "-r", target, "--", "packages"], options);
  const patchPaths = execFileSync(
    "git",
    ["ls-tree", "-r", "--name-only", target, "--", "packages/bundle/web-app"],
    options,
  )
    .split(/\r?\n/)
    .filter((entry) => entry.endsWith(".patch.yml"));
  const upstreamPatches = mergeWebPatches(
    patchPaths.map((patchPath) => execFileSync("git", ["show", `${target}:${patchPath}`], options)),
  );
  const root = join(FRONTEND_ROOT, "dsh-packages");
  const names = new Set<string>();
  for (const file of globSync("*/*/package.json", { cwd: root }))
    names.add(JSON.parse(readWorkspaceFile(root, file.replaceAll("\\", "/"))).name);
  const vue = readWorkspaceFile(root, "bundle/web-app/vue-client.patch.yml");
  const disabled = webPatch(vue).disabled;
  const archives = new Set(tarballPolicy().map((rule) => rule.name));
  const active = new Set(
    upstreamPatches.inserted
      .filter(({ id, name }) => !disabled.has(id) && !archives.has(name) && !names.has(name))
      .map((row) => row.name),
  );
  const byDir = new Map(
    packages.filter((pkg) => active.has(pkg.name)).map((pkg) => [pkg.directory, pkg.name]),
  );
  const rows = [
    ...files.matchAll(
      /^100(?:644|755) blob ([a-f0-9]{40})\tpackages\/([^/\n]+\/[^/\n]+)\/src\/client\/(.+)$/gm,
    ),
  ].filter((row) => byDir.has(row[2]!) && clientScript.test(row[3]!));
  const blobs = readBlobs(rows.map((row) => row[1]!));
  const info = new Map<string, { usesReact: boolean }>();
  for (const [, id, dir, path] of rows) {
    const name = byDir.get(dir!)!;
    if (!info.has(name) && usesReactRuntime(path!, blobs.get(id!)!))
      info.set(name, { usesReact: true });
  }
  verifyWebRows(FRONTEND_ROOT, upstreamPatches, vue, archives, names, info);
}
