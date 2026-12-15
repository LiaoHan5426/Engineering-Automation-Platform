import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

/** Ensure directory exists, creating parent directories recursively. */
export function ensureDir(dirPath: string, mode?: number): void {
  mkdirSync(dirPath, mode === undefined ? { recursive: true } : { recursive: true, mode });
}

/** Read and parse a UTF-8 JSON file. */
export function readJSON<T = Record<string, unknown>>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

/** Write formatted JSON (2-space indent + trailing newline) to disk, ensuring parent directory. */
export function writeJSON(filePath: string, data: unknown, options?: { mode?: number }): void {
  ensureDir(dirname(filePath));
  writeFileSync(
    filePath,
    `${JSON.stringify(data, undefined, 2)}\n`,
    options?.mode === undefined ? { encoding: "utf8" } : { encoding: "utf8", mode: options.mode },
  );
}

/** Remove a file, symlink, junction, or directory recursively, ignoring ENOENT. */
export function removePath(targetPath: string): void {
  try {
    const stat = lstatSync(targetPath);
    if (stat.isSymbolicLink()) unlinkSync(targetPath);
    else rmSync(targetPath, { recursive: true, force: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}

/** Create a directory symlink (or NTFS junction on Windows), replacing any existing target. */
export function linkDir(source: string, dest: string): void {
  removePath(dest);
  ensureDir(dirname(dest));
  symlinkSyncCompat(realpathSync(source), dest);
}

function symlinkSyncCompat(target: string, dest: string): void {
  symlinkSync(target, dest, process.platform === "win32" ? "junction" : "dir");
}

/** Read a JSON field from a package.json inside `dir`. */
export function readPackageJson<
  T extends { version?: string; name?: string } = { version: string },
>(dir: string): T {
  return readJSON<T>(join(dir, "package.json"));
}
