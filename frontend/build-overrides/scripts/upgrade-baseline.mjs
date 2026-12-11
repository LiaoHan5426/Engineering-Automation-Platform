#!/usr/bin/env node
/**
 * One-click baseline upgrade script for `frontend/` against `deepseek-harness`.
 *
 * Usage:
 *   vp run baseline:upgrade -- --tag dsh-v0.2.2-rc.6
 *   vp run baseline:upgrade -- --tag dsh-v0.2.2-rc.6 --pack-only
 *   vp run baseline:upgrade -- --version 0.2.2-rc.6 --skip-checkout --skip-build
 */
import { execFileSync, spawnSync } from "node:child_process";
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
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as tar from "tar";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = resolve(SCRIPT_DIR, "../..");
const REPO_ROOT = resolve(FRONTEND_ROOT, "..");
const HARNESS_DIR = resolve(REPO_ROOT, "deepseek-harness");
const HARNESS_DIST_NPM = resolve(HARNESS_DIR, "dist/npm");
const TARBALLS_DIR = resolve(FRONTEND_ROOT, "build-overrides/tarballs");
const UPSTREAM_LOCK = resolve(FRONTEND_ROOT, "upstream-lock.json");

const RUNTIME_SLUGS = new Set([
  "deepseek-ai-dsh-api-gateway",
  "deepseek-ai-dsh-api-remotes",
  "deepseek-ai-dsh-client-locale",
  "deepseek-ai-dsh-client-modules",
  "deepseek-ai-dsh-client-store",
  "deepseek-ai-dsh-package-manifest",
]);

function parseArgs(argv) {
  let tag;
  let version;
  const flags = new Set();
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--tag" && argv[i + 1]) {
      tag = argv[++i];
    } else if (a.startsWith("--tag=")) {
      tag = a.slice("--tag=".length);
    } else if (a === "--version" && argv[i + 1]) {
      version = argv[++i];
    } else if (a.startsWith("--version=")) {
      version = a.slice("--version=".length);
    } else if (a.startsWith("--")) {
      flags.add(a);
    }
  }
  return { tag, version, flags };
}

function runCmd(cmd, args, cwd) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, CI: "true" },
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function walkVersionBump(dir, oldVersion, newVersion) {
  const skip = new Set(["node_modules", ".desktop-build", "dist", "lib", "tarballs", ".git"]);
  const updated = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      updated.push(...walkVersionBump(full, oldVersion, newVersion));
    } else if (
      name === "package.json" ||
      name === "overrides-manifest.json" ||
      (dir === FRONTEND_ROOT && name === "pnpm-workspace.yaml")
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

async function migrateSingleTarball(oldFile, oldVersion, newVersion) {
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

async function migrateAllTarballs(oldVersion, newVersion) {
  const oldFiles = readdirSync(TARBALLS_DIR)
    .filter((f) => f.endsWith(`-${oldVersion}.tgz`))
    .sort();
  if (oldFiles.length === 0) {
    console.log(`upgrade-baseline: no *-${oldVersion}.tgz tarballs to migrate.`);
    return 0;
  }
  const concurrency = 8;
  let index = 0;
  async function worker() {
    while (index < oldFiles.length) {
      const file = oldFiles[index++];
      await migrateSingleTarball(file, oldVersion, newVersion);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, oldFiles.length) }, worker));
  return oldFiles.length;
}

function clearStalePnpmVirtualDirs() {
  const pnpmDir = join(FRONTEND_ROOT, "node_modules/.pnpm");
  if (!existsSync(pnpmDir)) return;
  const targets = /dsh-api-remote|dsh-client-modules|dsh-client-store|dsh-client-ui-dockkit/;
  for (const name of readdirSync(pnpmDir)) {
    if (targets.test(name)) {
      rmSync(join(pnpmDir, name), { recursive: true, force: true });
    }
  }
}

const { tag, version: explicitVersion, flags } = parseArgs(process.argv.slice(2));
if (!tag && !explicitVersion) {
  console.error("usage: node build-overrides/scripts/upgrade-baseline.mjs --tag <dsh-vX.Y.Z> [--pack-only] [--skip-build] [--skip-checkout]");
  process.exit(1);
}

const lock = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8"));
const oldCommit = lock.importedCommit;
const oldVersion = JSON.parse(readFileSync(resolve(FRONTEND_ROOT, "package.json"), "utf8")).version;

if (tag && !flags.has("--skip-checkout")) {
  runCmd("git", ["checkout", tag], HARNESS_DIR);
}

const newCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: HARNESS_DIR, encoding: "utf8" }).trim();
const harnessStorePkg = JSON.parse(
  readFileSync(resolve(HARNESS_DIR, "packages/client/store/package.json"), "utf8"),
);
const newVersion = explicitVersion ?? harnessStorePkg.version;

console.log(`upgrade-baseline: ${oldVersion} (${oldCommit.slice(0, 10)}) -> ${newVersion} (${newCommit.slice(0, 10)})`);

if (oldCommit !== newCommit) {
  const changedClientFiles = execFileSync(
    "git",
    ["diff", "--name-only", `${oldCommit}..${newCommit}`, "--", "packages/client"],
    { cwd: HARNESS_DIR, encoding: "utf8" },
  )
    .split(/\r?\n/)
    .filter((f) => f.includes("/src/client/"));
  if (changedClientFiles.length > 0) {
    console.log("upgrade-baseline: upstream src/client/ changes detected (review for Vue porting):");
    for (const f of changedClientFiles) console.log("  -", f);
  } else {
    console.log("upgrade-baseline: 0 upstream src/client/ source changes.");
  }
}

if (!flags.has("--skip-build")) {
  const prepArgs = ["build-overrides/scripts/prepare-upstream.mjs", "--selective", "--skip-install"];
  if (flags.has("--pack-only")) prepArgs.push("--pack-only");
  runCmd("node", prepArgs, FRONTEND_ROOT);
}

if (oldVersion !== newVersion) {
  const bumped = walkVersionBump(FRONTEND_ROOT, oldVersion, newVersion);
  console.log(`upgrade-baseline: bumped version in ${bumped.length} manifests.`);
  const migrated = await migrateAllTarballs(oldVersion, newVersion);
  console.log(`upgrade-baseline: migrated ${migrated} tarballs in parallel.`);
}

lock.importedCommit = newCommit;
lock.acceptedCommit = newCommit;
lock.validatedCommit = newCommit;
writeFileSync(UPSTREAM_LOCK, `${JSON.stringify(lock, null, 2)}\n`, "utf8");

runCmd("node", ["build-overrides/scripts/sync-tarballs.mjs", "--write"], FRONTEND_ROOT);
clearStalePnpmVirtualDirs();
runCmd("pnpm", ["install", "--no-frozen-lockfile"], FRONTEND_ROOT);
runCmd("pnpm", ["run", "check:fast"], FRONTEND_ROOT);
