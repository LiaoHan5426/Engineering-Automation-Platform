#!/usr/bin/env node
/**
 * Build and pack the pinned `deepseek-harness` submodule into `deepseek-harness/dist/npm/`.
 * Mirrors `f:\dsh-desktop` (`upstream:prepare-runtime`).
 *
 * Usage:
 *   node build-overrides/scripts/prepare-upstream.mjs [--skip-install] [--pack-only]
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "../../..");
const HARNESS_DIR = resolve(REPO_ROOT, "deepseek-harness");

const args = new Set(process.argv.slice(2));
const skipInstall = args.has("--skip-install");
const packOnly = args.has("--pack-only");

if (!existsSync(resolve(HARNESS_DIR, "package.json"))) {
  throw new Error(`prepare-upstream: missing deepseek-harness submodule at ${HARNESS_DIR}`);
}

function runPnpm(pnpmArgs, extraEnv = {}) {
  const result = spawnSync("pnpm", pnpmArgs, {
    cwd: HARNESS_DIR,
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

if (!skipInstall && !packOnly) {
  runPnpm(["install", "--frozen-lockfile"]);
}
if (!packOnly) {
  runPnpm(["run", "build"], { DSH_BUILD_CLIENT_PROFILE: "official" });
}
runPnpm(["run", "release:pack", "--family", "dsh"]);
