import { promises as fs } from "node:fs";
import { basename, dirname, join, normalize, sep } from "node:path";
import { FRONTEND_ROOT } from "./paths.ts";

const CONCURRENCY_LIMIT = 4;
const SKIP_DIRS = new Set([
  ".DS_Store",
  ".git",
  ".idea",
  ".vscode",
  ".dsh-home",
  ".desktop-build",
  "tarballs",
]);

function isPlaywrightOutputDir(parentDir: string, rootDir: string): boolean {
  const parent = normalize(parentDir);
  if (parent === rootDir) return true;
  return basename(dirname(parent)) === "apps" && dirname(dirname(parent)) === rootDir;
}

async function deleteTarget(itemPath: string, item: string, dryRun: boolean): Promise<void> {
  if (dryRun) {
    process.stdout.write(`[dry-run] remove ${itemPath}\n`);
    return;
  }
  try {
    await fs.rm(itemPath, { force: true, recursive: true });
    process.stdout.write(`removed ${itemPath}\n`);
  } catch (rmErr) {
    const err = rmErr as NodeJS.ErrnoException;
    if (err.code !== "EBUSY" || item !== "node_modules") throw rmErr;
    // vite-plus CLI holds an open lock on node_modules/.vite/task-cache during `vp run`.
    const entries = await fs.readdir(itemPath);
    for (const entry of entries) {
      if (entry === ".vite") continue;
      await fs.rm(join(itemPath, entry), { force: true, recursive: true }).catch(() => {});
    }
    process.stdout.write(`cleaned ${itemPath} (kept locked .vite cache)\n`);
  }
}

async function processItem(
  currentDir: string,
  item: string,
  targets: readonly string[],
  rootDir: string,
  dryRun: boolean,
): Promise<boolean> {
  if (SKIP_DIRS.has(item)) return false;
  try {
    const itemPath = normalize(join(currentDir, item));
    const isTarget =
      targets.includes(item) &&
      (item !== "test-results" || isPlaywrightOutputDir(currentDir, rootDir));
    if (!isTarget) return true;
    if (itemPath !== rootDir && !itemPath.startsWith(rootDir + sep)) {
      console.warn(`skipped (outside root): ${itemPath}`);
      return false;
    }
    await deleteTarget(itemPath, item, dryRun);
    return false;
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === "ENOENT") return false;
    console.error(`error handling ${item} in ${currentDir}: ${err.message}`);
    return false;
  }
}

async function cleanTargetsRecursively(
  currentDir: string,
  targets: readonly string[],
  rootDir: string,
  dryRun: boolean,
  depth = 0,
): Promise<void> {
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
      const shouldRecurse = await processItem(currentDir, item, targets, rootDir, dryRun);
      if (shouldRecurse && dirent.isDirectory()) {
        return cleanTargetsRecursively(
          normalize(join(currentDir, item)),
          targets,
          rootDir,
          dryRun,
          depth + 1,
        );
      }
      return null;
    });
    await Promise.allSettled(tasks);
  }
}

export async function runClean(rawArgs: readonly string[] = []): Promise<void> {
  const flags = new Set(rawArgs);
  const dryRun = flags.has("--dry-run");
  const deleteLockFile = flags.has("--del-lock");

  const targets = ["node_modules", "dist", "dist-ssr", "coverage", ".vitest", "test-results"];
  if (deleteLockFile) {
    targets.push("pnpm-lock.yaml");
  }

  process.stdout.write(
    `clean: targets=${targets.join(", ")} root=${FRONTEND_ROOT}${dryRun ? " (dry-run)" : ""}\n`,
  );
  const startTime = Date.now();
  await cleanTargetsRecursively(FRONTEND_ROOT, targets, FRONTEND_ROOT, dryRun);
  process.stdout.write(`clean: done in ${((Date.now() - startTime) / 1000).toFixed(2)}s\n`);
}
