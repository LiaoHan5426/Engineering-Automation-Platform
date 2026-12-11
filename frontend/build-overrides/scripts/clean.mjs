#!/usr/bin/env node
/**
 * Clean workspace `node_modules`, build/test artifacts, and optionally `pnpm-lock.yaml` (`--del-lock`).
 * Handles Windows `EBUSY` locks on `node_modules/.vite/task-cache` during `vp run` (modeled on
 * `Engineering-Automation-Platform-design/frontend/tooling/clean.mjs`).
 *
 * Usage:
 *   node build-overrides/scripts/clean.mjs [--del-lock] [--dry-run]
 */
import { promises as fs } from "node:fs";
import { basename, dirname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dryRun = process.argv.includes("--dry-run");
const deleteLockFile = process.argv.includes("--del-lock");

const CONCURRENCY_LIMIT = 4;
const SKIP_DIRS = new Set([".DS_Store", ".git", ".idea", ".vscode", ".dsh-home", ".desktop-build", "tarballs"]);

function isPlaywrightOutputDir(parentDir) {
  const parent = normalize(parentDir);
  if (parent === rootDir) return true;
  return basename(dirname(parent)) === "apps" && dirname(dirname(parent)) === rootDir;
}

async function deleteTarget(itemPath, item) {
  if (dryRun) {
    console.log(`[dry-run] remove ${itemPath}`);
    return;
  }
  try {
    await fs.rm(itemPath, { force: true, recursive: true });
    console.log(`removed ${itemPath}`);
  } catch (rmErr) {
    if (rmErr.code !== "EBUSY" || item !== "node_modules") throw rmErr;
    // vite-plus CLI holds an open lock on node_modules/.vite/task-cache during `vp run`.
    const entries = await fs.readdir(itemPath);
    for (const entry of entries) {
      if (entry === ".vite") continue;
      await fs.rm(join(itemPath, entry), { force: true, recursive: true }).catch(() => {});
    }
    console.log(`cleaned ${itemPath} (kept locked .vite cache)`);
  }
}

async function processItem(currentDir, item, targets) {
  if (SKIP_DIRS.has(item)) return false;
  try {
    const itemPath = normalize(join(currentDir, item));
    const isTarget = targets.includes(item) && (item !== "test-results" || isPlaywrightOutputDir(currentDir));
    if (!isTarget) return true;
    if (itemPath !== rootDir && !itemPath.startsWith(rootDir + sep)) {
      console.warn(`skipped (outside root): ${itemPath}`);
      return false;
    }
    await deleteTarget(itemPath, item);
    return false;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    console.error(`error handling ${item} in ${currentDir}: ${error.message}`);
    return false;
  }
}

async function cleanTargetsRecursively(currentDir, targets, depth = 0) {
  if (depth > 10) return;

  let dirents;
  try {
    dirents = await fs.readdir(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (let i = 0; i < dirents.length; i += CONCURRENCY_LIMIT) {
    const batch = dirents.slice(i, i + CONCURRENCY_LIMIT);
    const tasks = batch.map(async (dirent) => {
      const item = dirent.name;
      const shouldRecurse = await processItem(currentDir, item, targets);
      if (shouldRecurse && dirent.isDirectory()) {
        return cleanTargetsRecursively(normalize(join(currentDir, item)), targets, depth + 1);
      }
      return null;
    });
    await Promise.allSettled(tasks);
  }
}

const targets = ["node_modules", "dist", "dist-ssr", "coverage", ".vitest", "test-results"];
if (deleteLockFile) {
  targets.push("pnpm-lock.yaml");
}

console.log(`clean: targets=${targets.join(", ")} root=${rootDir}${dryRun ? " (dry-run)" : ""}`);
const startTime = Date.now();
await cleanTargetsRecursively(rootDir, targets);
console.log(`clean: done in ${((Date.now() - startTime) / 1000).toFixed(2)}s`);
