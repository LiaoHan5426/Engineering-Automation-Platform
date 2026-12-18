import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import { basename, delimiter, dirname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const FRONTEND_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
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

function isPlaywrightOutputDir(parentDir, rootDir) {
  const parent = normalize(parentDir);
  if (parent === rootDir) return true;
  return basename(dirname(parent)) === "apps" && dirname(dirname(parent)) === rootDir;
}

async function deleteTarget(itemPath, item, dryRun) {
  if (dryRun) {
    process.stdout.write(`[dry-run] remove ${itemPath}\n`);
    return;
  }
  try {
    await fs.rm(itemPath, { force: true, recursive: true });
    process.stdout.write(`removed ${itemPath}\n`);
    return false;
  } catch (rmErr) {
    if (rmErr?.code !== "EBUSY" || item !== "node_modules") throw rmErr;
    // vite-plus CLI holds an open lock on node_modules/.vite/task-cache during `vp run`.
    const entries = await fs.readdir(itemPath);
    for (const entry of entries) {
      if (entry === ".vite") continue;
      await fs.rm(join(itemPath, entry), { force: true, recursive: true }).catch(() => {});
    }
    process.stdout.write(`cleaned ${itemPath} (kept locked .vite cache)\n`);
    return true;
  }
}

async function processItem(currentDir, item, targets, rootDir, dryRun) {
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
    if (error?.code === "ENOENT") return false;
    console.error(`error handling ${item} in ${currentDir}: ${error?.message ?? error}`);
    return false;
  }
}

async function cleanTargetsRecursively(currentDir, targets, rootDir, dryRun, depth = 0) {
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

async function main() {
  const flags = new Set(process.argv.slice(2));
  const dryRun = flags.has("--dry-run");
  const deleteLockFile = flags.has("--del-lock");
  const runInstall = flags.has("--install");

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

  if (runInstall && !dryRun) {
    // Strip workspace node_modules/.bin from PATH so `vp` resolves to the global CLI binary
    // rather than the just-deleted `node_modules/.bin/vp.ps1` shim.
    const pathKey = Object.keys(process.env).find((k) => k.toLowerCase() === "path") ?? "PATH";
    const cleanPath = (process.env[pathKey] ?? "")
      .split(delimiter)
      .filter((entry) => !entry.toLowerCase().includes(`${sep}node_modules${sep}.bin`))
      .join(delimiter);
    const execEnv = { ...process.env, [pathKey]: cleanPath };
    const runVp = (args) => {
      let res = spawnSync("vp", args, { cwd: FRONTEND_ROOT, env: execEnv, stdio: "inherit" });
      if (res.error?.code === "ENOENT" && process.platform === "win32") {
        res = spawnSync("vp", args, {
          cwd: FRONTEND_ROOT,
          env: execEnv,
          shell: true,
          stdio: "inherit",
        });
      }
      if (res.error) throw res.error;
      return res.status ?? 1;
    };
    // `postinstall` runs with `--no-cache`, so locked `.vite` cache does not affect reinstall.
    process.exitCode = runVp(["install"]);
  }
}

await main();
