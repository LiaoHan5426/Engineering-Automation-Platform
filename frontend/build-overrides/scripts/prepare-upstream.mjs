#!/usr/bin/env node
/**
 * Build and pack the pinned `deepseek-harness` submodule into `deepseek-harness/dist/npm/`.
 * Mirrors `dsh-desktop` (`upstream:prepare-runtime`), with `--selective` / `--packages`
 * and `--sync` / `--install` options for one-click incremental tarball updates.
 *
 * Usage:
 *   node build-overrides/scripts/prepare-upstream.mjs [--skip-install] [--pack-only]
 *   node build-overrides/scripts/prepare-upstream.mjs --selective [--packages a,b] [--skip-install] [--pack-only] [--sync] [--install]
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = resolve(SCRIPT_DIR, "../..");
const REPO_ROOT = resolve(FRONTEND_ROOT, "..");
const HARNESS_DIR = resolve(REPO_ROOT, "deepseek-harness");
const HARNESS_DIST_NPM = resolve(HARNESS_DIR, "dist/npm");
const OVERRIDES_MANIFEST = resolve(FRONTEND_ROOT, "build-overrides/overrides-manifest.json");

const RUNTIME_ALIGNMENT_PACKAGES = [
  "@deepseek-ai/dsh-api-gateway",
  "@deepseek-ai/dsh-api-remotes",
  "@deepseek-ai/dsh-client-locale",
  "@deepseek-ai/dsh-client-modules",
  "@deepseek-ai/dsh-client-store",
  "@deepseek-ai/dsh-package-manifest",
];

const argv = process.argv.slice(2);
const flags = new Set(argv);
const skipInstall = flags.has("--skip-install");
const packOnly = flags.has("--pack-only");
const syncAfter = flags.has("--sync");
const installAfter = flags.has("--install");

let explicitPackages;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === "--packages" && argv[i + 1]) {
    explicitPackages = argv[i + 1].split(",").map((s) => s.trim()).filter(Boolean);
  } else if (argv[i].startsWith("--packages=")) {
    explicitPackages = argv[i].slice("--packages=".length).split(",").map((s) => s.trim()).filter(Boolean);
  }
}
const selective = flags.has("--selective") || explicitPackages !== undefined;

if (!existsSync(resolve(HARNESS_DIR, "package.json"))) {
  throw new Error(`prepare-upstream: missing deepseek-harness submodule at ${HARNESS_DIR}`);
}

function runCmd(cmd, cmdArgs, cwd, extraEnv = {}) {
  const result = spawnSync(cmd, cmdArgs, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      CI: "true",
      ...extraEnv,
    },
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function listHarnessWorkspacePackages() {
  const res = spawnSync("pnpm", ["ls", "-r", "--depth", "-1", "--json"], {
    cwd: HARNESS_DIR,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (res.status !== 0 || !res.stdout) return undefined;
  try {
    const rows = JSON.parse(res.stdout);
    return new Set(rows.map((r) => r.name).filter(Boolean));
  } catch {
    return undefined;
  }
}

function resolveTargetPackages() {
  if (explicitPackages !== undefined) return explicitPackages;
  const manifest = existsSync(OVERRIDES_MANIFEST)
    ? JSON.parse(readFileSync(OVERRIDES_MANIFEST, "utf8"))
    : {};
  const candidates = [...new Set([...RUNTIME_ALIGNMENT_PACKAGES, ...Object.keys(manifest)])].sort();
  const available = listHarnessWorkspacePackages();
  return available === undefined ? candidates : candidates.filter((pkg) => available.has(pkg));
}

if (!skipInstall && !packOnly) {
  runCmd("pnpm", ["install", "--frozen-lockfile"], HARNESS_DIR);
}

if (selective) {
  const targets = resolveTargetPackages();
  if (!packOnly) {
    runCmd("pnpm", ["run", "build:lib:host"], HARNESS_DIR, { DSH_BUILD_CLIENT_PROFILE: "official" });
  }
  mkdirSync(HARNESS_DIST_NPM, { recursive: true });
  const filterArgs = targets.flatMap((pkg) => ["--filter", pkg]);
  runCmd("pnpm", [...filterArgs, "pack", "--pack-destination", HARNESS_DIST_NPM], HARNESS_DIR);

  // pnpm pack writes `@scope+pkg@ver.tgz` or `scope-pkg-ver.tgz`; normalize `@` if present
  for (const pkg of targets) {
    const unscoped = pkg.slice("@deepseek-ai/".length);
    const version = JSON.parse(readFileSync(resolve(FRONTEND_ROOT, "package.json"), "utf8")).version;
    const expected = join(HARNESS_DIST_NPM, `deepseek-ai-${unscoped}-${version}.tgz`);
    const pnpmNamed = join(HARNESS_DIST_NPM, `deepseek-ai-${unscoped}@${version}.tgz`);
    if (!existsSync(expected) && existsSync(pnpmNamed)) {
      renameSync(pnpmNamed, expected);
    }
  }
} else {
  if (!packOnly) {
    runCmd("pnpm", ["run", "build"], HARNESS_DIR, { DSH_BUILD_CLIENT_PROFILE: "official" });
  }
  runCmd("pnpm", ["run", "release:pack", "--family", "dsh"], HARNESS_DIR);
}

if (syncAfter) {
  runCmd("node", ["build-overrides/scripts/sync-tarballs.mjs", "--write"], FRONTEND_ROOT);
  runCmd("node", ["build-overrides/scripts/verify-overrides.mjs"], FRONTEND_ROOT);
}

if (installAfter) {
  runCmd("pnpm", ["install"], FRONTEND_ROOT);
}
