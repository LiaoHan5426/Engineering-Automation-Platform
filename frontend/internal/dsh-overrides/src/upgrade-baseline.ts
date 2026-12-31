import { execGit, readJSON, readPackageJson, runCommand } from "@eap/node-utils";
import { writeBaseline } from "./lock-format.ts";
import { existsSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  FRONTEND_ROOT,
  HARNESS_DIR,
  HARNESS_DIST_NPM,
  TARBALLS_DIR,
  UPSTREAM_LOCK,
} from "./paths.ts";
import { ensureHarnessRef, printBaselineDiff } from "./diff-baseline.ts";
import { runPrepareUpstream } from "./prepare-upstream.ts";
import { publishArchive, runSyncTarballs } from "./sync-tarballs.ts";
import { verifyHybridUpgrade } from "./verify-overrides.ts";
import { syncScripts } from "./sync-scripts.ts";
import { runOverlays } from "./overlay.ts";
import { assertNoRetiredConsumers, syncCatalog } from "./catalog-delta.ts";
import { verifyTargetWeb } from "./target-web.ts";
import { versionPlan } from "./version-plan.ts";
import { assertCleanHarness } from "./harness-state.ts";

import { assertArchiveSet, assertImportTarget, reviewBase, tarballPolicy } from "./policy.ts";

export function upgradeArgs([release, mode, ...extra]: readonly string[]): string[] {
  if (
    !release ||
    !/^(?:dsh-v)?\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(release) ||
    (mode !== undefined && mode !== "--apply") ||
    extra.length
  ) {
    throw new Error("usage: vp run upgrade <version> [--apply]");
  }
  const tag = release.startsWith("dsh-v") ? release : `dsh-v${release}`;
  return ["--tag", tag, mode ?? "--dry-run"];
}

function parseArgs(argv: readonly string[]): {
  tag: string | undefined;
  version: string | undefined;
  flags: Set<string>;
} {
  let tag: string | undefined;
  let version: string | undefined;
  const flags = new Set<string>();
  const allowed = new Set([
    "--fetch",
    "--apply",
    "--dry-run",
    "--skip-checkout",
    "--skip-build",
    "--pack-only",
    "--offline",
    "--prefer-offline",
    "--ignore-scripts",
    "--refresh-lock",
  ]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    const key = arg.split("=", 1)[0]!;
    if (key === "--tag" || key === "--version") {
      if ((key === "--tag" ? tag : version) !== undefined)
        throw new Error(`upgrade-baseline: duplicate ${key}`);
      const value = arg === key ? argv[++i] : arg.slice(key.length + 1);
      if (!value || value.startsWith("-") || /\s/.test(value))
        throw new Error(`upgrade-baseline: invalid value for ${key}`);
      if (key === "--tag") tag = value;
      else version = value;
      continue;
    }
    if (!allowed.has(arg)) throw new Error(`upgrade-baseline: unknown argument ${arg}`);
    if (flags.has(arg)) throw new Error(`upgrade-baseline: duplicate ${arg}`);
    flags.add(arg);
  }
  for (const [a, b] of [
    ["--apply", "--dry-run"],
    ["--offline", "--prefer-offline"],
    ["--skip-build", "--pack-only"],
  ] as const)
    if (flags.has(a) && flags.has(b)) throw new Error(`upgrade-baseline: ${a} conflicts with ${b}`);
  return { tag, version, flags };
}

export async function migrateSingleTarball(
  oldFile: string,
  oldVersion: string,
  newVersion: string,
): Promise<void> {
  const pkgSlug = oldFile.slice(0, -`-${oldVersion}.tgz`.length);
  const oldTgz = join(TARBALLS_DIR, oldFile);
  const newFile = `${pkgSlug}-${newVersion}.tgz`;
  const newTgz = join(TARBALLS_DIR, newFile);
  const distTgz = join(HARNESS_DIST_NPM, newFile);

  const rule = tarballPolicy().find((item) => item.slug === pkgSlug);
  if (!rule) throw new Error(`No migration rule for ${pkgSlug}`);
  await publishArchive(distTgz, newTgz, oldTgz, rule.mode);
  if (oldTgz !== newTgz) unlinkSync(oldTgz);
}

function checkTarballInputs(oldVersion: string, newVersion: string): string[] {
  const entries = readdirSync(TARBALLS_DIR);
  const oldFiles = entries.filter((f) => f.endsWith(`-${oldVersion}.tgz`)).toSorted();
  const missing = oldFiles
    .map((file) => file.slice(0, -oldVersion.length - 4) + newVersion + ".tgz")
    .filter((file) => !existsSync(join(HARNESS_DIST_NPM, file)));
  if (missing.length) {
    throw new Error(`upgrade-baseline: missing upstream artifacts: ${missing.join(", ")}`);
  }
  assertArchiveSet(entries, oldVersion);
  for (const { slug, mode } of tarballPolicy()) {
    if (mode === "hybrid")
      verifyHybridUpgrade(
        join(TARBALLS_DIR, `${slug}-${oldVersion}.tgz`),
        join(HARNESS_DIST_NPM, `${slug}-${newVersion}.tgz`),
      );
  }
  return oldFiles;
}

async function migrateAllTarballs(
  oldFiles: string[],
  oldVersion: string,
  newVersion: string,
): Promise<number> {
  const concurrency = 8;
  let index = 0;
  async function worker(): Promise<void> {
    while (index < oldFiles.length) {
      const file = oldFiles[index++];
      if (file !== undefined) {
        await migrateSingleTarball(file, oldVersion, newVersion);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, oldFiles.length) }, worker));
  return oldFiles.length;
}

export async function runUpgradeBaseline(
  rawArgs: readonly string[] = [],
  cli = process.argv[1]!,
): Promise<void> {
  const { tag, version: explicitVersion, flags } = parseArgs(rawArgs);
  if (!tag && !explicitVersion) {
    throw new Error(
      "usage: dsh-overrides upgrade-baseline --tag <dsh-vX.Y.Z> [--pack-only] [--skip-build] [--skip-checkout]",
    );
  }

  const lock = readJSON<{
    importedCommit: string;
    acceptedCommit: string;
    validatedCommit: string;
    migrationManifest: string;
    mirroredScripts: string[];
    mirroredPackages: string[];
  }>(UPSTREAM_LOCK);
  const oldCommit = lock.importedCommit;
  const { version: oldVersion } = await readPackageJson(FRONTEND_ROOT);
  if (!oldVersion) throw new Error("upgrade-baseline: missing version in frontend/package.json");

  const base = reviewBase(lock);
  const targetVersion = (target: string): string => {
    const version = JSON.parse(
      execGit(HARNESS_DIR, ["show", `${target}:packages/client/store/package.json`]),
    ).version;
    if (typeof version !== "string" || !version)
      throw new Error("upgrade-baseline: missing target version");
    const tagged = /^(?:refs\/tags\/)?dsh-v(\d+\..+)$/.exec(tag ?? "")?.[1];
    for (const expected of [tagged, explicitVersion]) {
      if (expected !== undefined && expected !== version)
        throw new Error(
          `upgrade-baseline: version mismatch: requested ${expected}, commit ${target} has ${version}`,
        );
    }
    return version;
  };
  const checkVersions = (target: string, projected: { text?: string }) => {
    const version = targetVersion(target);
    verifyTargetWeb(target);
    const plan = versionPlan(FRONTEND_ROOT, oldVersion, version, lock, projected.text);
    process.stdout.write(`upgrade-baseline: version changes planned in ${plan.size} manifests.\n`);
  };
  const overlayArgs = (target: string) => ["--from", base, "--tag", target];
  const preview = (target: string) => {
    const pending = new Map<string, Set<string>>();
    const projected = {};
    const retired = syncCatalog(base, target, false, pending, projected);
    for (const [file, names] of pending)
      process.stdout.write(`verify after install: ${file} ${[...names].join(", ")}\n`);
    const blocked = runOverlays(overlayArgs(target), pending);
    const summary = `Upgrade preview blocked: ${retired} retired references, ${blocked} overlay blockers.`;
    try {
      syncScripts(lock, target, false);
    } catch (cause) {
      if (!retired && !blocked) throw cause;
      const reason = cause instanceof Error ? cause.message.split(/\r?\n/, 1)[0] : "unknown error";
      throw new Error(`${summary}\nScript mirror check failed: ${reason}`, { cause });
    }
    if (retired || blocked)
      throw new Error(`${summary} Resolve the reported paths before applying.`);
    checkVersions(target, projected);
  };
  const preflight = (target: string) => {
    assertImportTarget(lock, target);
    const projected = {};
    const pending = assertNoRetiredConsumers(base, target, projected);
    checkVersions(target, projected);
    runOverlays([...overlayArgs(target), "--check"], pending);
    syncScripts(lock, target, false);
  };
  let checked: string | undefined;
  if (tag && !flags.has("--skip-checkout")) {
    const targetCommit = ensureHarnessRef(tag, flags.has("--fetch"));
    if (!flags.has("--apply")) {
      printBaselineDiff(base, targetCommit);
      preview(targetCommit);
      return;
    }
    preflight(targetCommit);
    assertCleanHarness("upgrade-baseline");
    checked = targetCommit;
    runCommand("git", ["checkout", "--detach", targetCommit], { cwd: HARNESS_DIR });
  }

  const newCommit = execGit(HARNESS_DIR, ["rev-parse", "HEAD"]);
  if (
    tag &&
    flags.has("--skip-checkout") &&
    ensureHarnessRef(tag, flags.has("--fetch")) !== newCommit
  )
    throw new Error("upgrade-baseline: --skip-checkout requires HEAD to match --tag");
  const harnessStorePkg = await readPackageJson(join(HARNESS_DIR, "packages/client/store"));
  const newVersion = targetVersion(newCommit);
  if (harnessStorePkg.version !== newVersion)
    throw new Error(
      `upgrade-baseline: checkout version mismatch: expected ${newVersion}, got ${harnessStorePkg.version}`,
    );

  process.stdout.write(
    `upgrade-baseline: ${oldVersion} (${oldCommit.slice(0, 10)}) -> ${newVersion} (${newCommit.slice(0, 10)})\n`,
  );

  if (base !== newCommit) {
    printBaselineDiff(base, newCommit);
  }
  if (!flags.has("--apply")) {
    preview(newCommit);
    return;
  }

  if (checked === undefined) preflight(newCommit);
  assertCleanHarness("upgrade-baseline", checked ?? newCommit);
  if (checked && checked !== newCommit)
    throw new Error("Harness HEAD changed after upgrade preflight");
  if (!flags.has("--skip-build")) {
    const prepArgs = ["--selective", "--skip-install"];
    if (flags.has("--pack-only")) prepArgs.push("--pack-only");
    await runPrepareUpstream(prepArgs);
  }

  const rebuildSameRelease = oldVersion === newVersion && oldCommit !== newCommit;
  const inputs =
    oldVersion !== newVersion || rebuildSameRelease
      ? checkTarballInputs(oldVersion, newVersion)
      : [];
  preflight(newCommit);
  assertCleanHarness("upgrade-baseline", newCommit);
  syncScripts(lock, newCommit, true);
  syncCatalog(base, newCommit, true);
  const bumped = versionPlan(FRONTEND_ROOT, oldVersion, newVersion, lock);
  for (const [file, text] of bumped) writeFileSync(join(FRONTEND_ROOT, file), text);
  process.stdout.write(`upgrade-baseline: aligned versions in ${bumped.size} manifests.\n`);
  if (inputs.length) {
    const migrated = await migrateAllTarballs(inputs, oldVersion, newVersion);
    process.stdout.write(`upgrade-baseline: migrated ${migrated} tarballs in parallel.\n`);
  }

  await runSyncTarballs(["--write"]);
  // pnpm owns its virtual store. Use --refresh-lock for a forced reinstall.
  const install = ["install", "--no-frozen-lockfile"];
  for (const flag of ["--offline", "--prefer-offline", "--ignore-scripts"])
    if (flags.has(flag)) install.push(flag);
  if (rebuildSameRelease || flags.has("--refresh-lock")) install.push("--force");
  runCommand("vp", install, { cwd: FRONTEND_ROOT });
  // Re-resolve every import without the planning allowance before writing any overlay.
  // pnpm replaced the dependency tree. Discard all pre-install module resolution caches.
  runCommand(process.execPath, [cli, "overlays", ...overlayArgs(newCommit), "--write"], {
    cwd: FRONTEND_ROOT,
  });
  runCommand("vp", ["exec", "pnpm", "peers", "check"], { cwd: FRONTEND_ROOT });
  // Installation precedes overlay writes, so even a successful postinstall can be stale.
  // Build the packer and product packages, never the historical upgrade CLI itself.
  runCommand(
    "vp",
    ["run", "--no-cache", "--filter", "@eap/dsh-pack", "--filter", "./dsh-packages/**", "stub"],
    { cwd: FRONTEND_ROOT },
  );
  runCommand("vp", ["run", "check:fast"], { cwd: FRONTEND_ROOT });
  if (newCommit !== oldCommit) {
    writeBaseline(UPSTREAM_LOCK, { ...lock, importedCommit: newCommit, status: "pending-review" });
    process.stdout.write(
      "Baseline imported. Product validation and acceptance are still required.\n",
    );
  }
}
