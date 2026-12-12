#!/usr/bin/env node
/**
 * Align `../deepseek-harness` to `frontend/upstream-lock.json`'s `acceptedCommit`
 * and rebuild `@deepseek-ai/dsh-desktop` + `@deepseek-ai/dsh-desktop-host` for `dev:desktop`.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = resolve(SCRIPT_DIR, "../..");
const REPO_ROOT = resolve(FRONTEND_ROOT, "..");
const HARNESS_DIR = resolve(REPO_ROOT, "deepseek-harness");
const UPSTREAM_LOCK = resolve(FRONTEND_ROOT, "upstream-lock.json");

function git(args) {
  return execFileSync("git", ["-C", HARNESS_DIR, ...args], { encoding: "utf8" }).trim();
}

if (!existsSync(HARNESS_DIR)) {
  throw new Error(`desktop:sync-harness: missing checkout at ${HARNESS_DIR}`);
}

const lock = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8"));
const targetCommit = lock.acceptedCommit;
if (typeof targetCommit !== "string" || targetCommit.length === 0) {
  throw new Error("desktop:sync-harness: upstream-lock.json has no acceptedCommit");
}

const currentHead = git(["rev-parse", "HEAD"]);
if (currentHead !== targetCommit) {
  const dirty = git(["status", "--porcelain"]);
  if (dirty.length > 0) {
    throw new Error(
      `desktop:sync-harness: ${HARNESS_DIR} has uncommitted changes; clean or commit before switching ${currentHead.slice(0, 10)} -> ${targetCommit.slice(0, 10)}`,
    );
  }
  console.log(`Checking out deepseek-harness ${targetCommit.slice(0, 10)}...`);
  git(["checkout", targetCommit]);
} else {
  console.log(`deepseek-harness already at ${targetCommit.slice(0, 10)}.`);
}

console.log("Building deepseek-harness host libraries and desktop bundles...");
const res = spawnSync(
  "pnpm",
  ["--config.verifyDepsBeforeRun=false", "run", "build:lib:host"],
  {
    cwd: HARNESS_DIR,
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);
if (res.status !== 0) {
  process.exit(res.status ?? 1);
}
