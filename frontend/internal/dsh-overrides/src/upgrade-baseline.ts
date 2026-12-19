import { execGit, readJSON, readPackageJson, runCommand, writeJSON } from "@eap/node-utils";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tar from "tar";
import {
  FRONTEND_ROOT,
  HARNESS_DIR,
  HARNESS_DIST_NPM,
  TARBALLS_DIR,
  UPSTREAM_LOCK,
} from "./paths.ts";
import { ensureHarnessRef, printBaselineDiff } from "./diff-baseline.ts";
import { runPrepareUpstream } from "./prepare-upstream.ts";
import { runSyncTarballs } from "./sync-tarballs.ts";

const RUNTIME_SLUGS = new Set([
  "deepseek-ai-dsh-api-gateway",
  "deepseek-ai-dsh-api-remotes",
  "deepseek-ai-dsh-client-modules",
  "deepseek-ai-dsh-client-store",
  "deepseek-ai-dsh-package-manifest",
  "deepseek-ai-dsh-typert-registry",
]);

function parseArgs(argv: readonly string[]): {
  tag: string | undefined;
  version: string | undefined;
  flags: Set<string>;
} {
  let tag: string | undefined;
  let version: string | undefined;
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--tag" && argv[i + 1]) {
      tag = argv[++i];
    } else if (a?.startsWith("--tag=")) {
      tag = a.slice("--tag=".length);
    } else if (a === "--version" && argv[i + 1]) {
      version = argv[++i];
    } else if (a?.startsWith("--version=")) {
      version = a.slice("--version=".length);
    } else if (a?.startsWith("--")) {
      flags.add(a);
    }
  }
  return { tag, version, flags };
}

function walkVersionBump(dir: string, oldVersion: string, newVersion: string): string[] {
  const skip = new Set(["node_modules", ".desktop-build", "dist", "lib", "tarballs", ".git"]);
  const updated: string[] = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      updated.push(...walkVersionBump(full, oldVersion, newVersion));
    } else if (
      name === "package.json" ||
      name === "overrides-manifest.json" ||
      (dir === FRONTEND_ROOT &&
        (name === "pnpm-workspace.yaml" || name === "migration-manifest.json"))
    ) {
      const raw = readFileSync(full, "utf8");
      if (raw.includes(oldVersion)) {
        writeFileSync(full, raw.replaceAll(oldVersion, newVersion), "utf8");
        updated.push(full.slice(FRONTEND_ROOT.length + 1));
      }
    }
  }
  return updated;
}

async function migrateSingleTarball(
  oldFile: string,
  oldVersion: string,
  newVersion: string,
): Promise<void> {
  const pkgSlug = oldFile.slice(0, -`-${oldVersion}.tgz`.length);
  const oldTgz = join(TARBALLS_DIR, oldFile);
  const newFile = `${pkgSlug}-${newVersion}.tgz`;
  const newTgz = join(TARBALLS_DIR, newFile);
  const distTgz = join(HARNESS_DIST_NPM, newFile);

  const stage = mkdtempSync(join(tmpdir(), "dsh-up-tgz-"));
  const oldDir = join(stage, "old");
  const newDir = join(stage, "new");
  mkdirSync(oldDir, { recursive: true });
  mkdirSync(newDir, { recursive: true });

  try {
    await tar.x({ file: oldTgz, cwd: oldDir, strict: true });

    if (existsSync(distTgz)) {
      await tar.x({ file: distTgz, cwd: newDir, strict: true });
      const oldClientJs = join(oldDir, "package/lib/client.js");
      const oldClientMap = join(oldDir, "package/lib/client.js.map");
      const oldIndexJs = join(oldDir, "package/lib/index.js");
      const hasStaticLinked =
        existsSync(oldIndexJs) &&
        readFileSync(oldIndexJs, "utf8").includes("__$dsh_client_module_manifest");

      if (pkgSlug === "deepseek-ai-dsh-client-modules" || hasStaticLinked) {
        cpSync(join(oldDir, "package/lib"), join(newDir, "package/lib"), { recursive: true });
      } else if (!RUNTIME_SLUGS.has(pkgSlug) && existsSync(oldClientJs)) {
        cpSync(oldClientJs, join(newDir, "package/lib/client.js"));
        if (existsSync(oldClientMap)) {
          cpSync(oldClientMap, join(newDir, "package/lib/client.js.map"));
        }
      }
    } else {
      cpSync(join(oldDir, "package"), join(newDir, "package"), { recursive: true });
      const pkgJsonPath = join(newDir, "package/package.json");
      writeFileSync(
        pkgJsonPath,
        readFileSync(pkgJsonPath, "utf8").replaceAll(oldVersion, newVersion),
        "utf8",
      );
    }

    await tar.c({ gzip: true, file: newTgz, cwd: newDir, portable: true }, ["package"]);
    unlinkSync(oldTgz);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

async function migrateAllTarballs(oldVersion: string, newVersion: string): Promise<number> {
  const oldFiles = readdirSync(TARBALLS_DIR)
    .filter((f) => f.endsWith(`-${oldVersion}.tgz`))
    .toSorted();
  if (oldFiles.length === 0) {
    process.stdout.write(`upgrade-baseline: no *-${oldVersion}.tgz tarballs to migrate.\n`);
    return 0;
  }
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

function clearStalePnpmVirtualDirs(): void {
  const pnpmDir = join(FRONTEND_ROOT, "node_modules/.pnpm");
  if (!existsSync(pnpmDir)) return;
  const targets = /dsh-api-remote|dsh-client-modules|dsh-client-store|dsh-client-ui-dockkit/;
  for (const name of readdirSync(pnpmDir)) {
    if (targets.test(name)) {
      rmSync(join(pnpmDir, name), { recursive: true, force: true });
    }
  }
}

export async function runUpgradeBaseline(rawArgs: readonly string[] = []): Promise<void> {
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
  }>(UPSTREAM_LOCK);
  const oldCommit = lock.importedCommit;
  const { version: oldVersion } = readPackageJson<{ version: string }>(FRONTEND_ROOT);

  if (tag && !flags.has("--skip-checkout")) {
    ensureHarnessRef(tag, flags.has("--fetch"));
    if (flags.has("--dry-run")) {
      const targetCommit = execGit(HARNESS_DIR, ["rev-parse", "--verify", `${tag}^{commit}`]);
      printBaselineDiff(oldCommit, targetCommit);
      return;
    }
    runCommand("git", ["checkout", tag], { cwd: HARNESS_DIR });
  }

  const newCommit = execGit(HARNESS_DIR, ["rev-parse", "HEAD"]);
  const harnessStorePkg = readPackageJson<{ version: string }>(
    join(HARNESS_DIR, "packages/client/store"),
  );
  const newVersion = explicitVersion ?? harnessStorePkg.version;

  process.stdout.write(
    `upgrade-baseline: ${oldVersion} (${oldCommit.slice(0, 10)}) -> ${newVersion} (${newCommit.slice(0, 10)})\n`,
  );

  if (oldCommit !== newCommit) {
    printBaselineDiff(oldCommit, newCommit);
  }
  if (flags.has("--dry-run")) return;

  if (!flags.has("--skip-build")) {
    const prepArgs = ["--selective", "--skip-install"];
    if (flags.has("--pack-only")) prepArgs.push("--pack-only");
    await runPrepareUpstream(prepArgs);
  }

  if (oldVersion !== newVersion) {
    const bumped = walkVersionBump(FRONTEND_ROOT, oldVersion, newVersion);
    process.stdout.write(`upgrade-baseline: bumped version in ${bumped.length} manifests.\n`);
    const migrated = await migrateAllTarballs(oldVersion, newVersion);
    process.stdout.write(`upgrade-baseline: migrated ${migrated} tarballs in parallel.\n`);
  }

  lock.importedCommit = newCommit;
  lock.acceptedCommit = newCommit;
  lock.validatedCommit = newCommit;
  writeJSON(UPSTREAM_LOCK, lock);

  await runSyncTarballs(["--write"]);
  clearStalePnpmVirtualDirs();
  const lockfilePath = join(FRONTEND_ROOT, "pnpm-lock.yaml");
  if ((oldVersion !== newVersion || flags.has("--refresh-lock")) && existsSync(lockfilePath)) {
    unlinkSync(lockfilePath);
  }
  runCommand("pnpm", ["install", "--no-frozen-lockfile"], { cwd: FRONTEND_ROOT });
  runCommand("pnpm", ["run", "check:fast"], { cwd: FRONTEND_ROOT });
}
