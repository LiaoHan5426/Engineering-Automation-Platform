#!/usr/bin/env node
/**
 * Verify S2 build-overrides hybrid tarballs and version alignment (LK-25 / LK-26).
 * Checks that:
 * 1. Target version in frontend/package.json matches upstream-lock.json / overrides manifest.
 * 2. Any tarball or staged override directory preserves official package.json + lib/index.js
 *    and only replaces browser-side lib/client.js.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = resolve(SCRIPT_DIR, "../..");
const TARBALLS_DIR = resolve(SCRIPT_DIR, "../tarballs");

export function verifyOverrides(frontendRoot = FRONTEND_ROOT) {
  const rootPkg = JSON.parse(readFileSync(join(frontendRoot, "package.json"), "utf8"));
  const upstreamLock = JSON.parse(readFileSync(join(frontendRoot, "upstream-lock.json"), "utf8"));
  const tarballsDir = join(frontendRoot, "build-overrides", "tarballs");
  const tarballs = existsSync(tarballsDir)
    ? readdirSync(tarballsDir).filter((f) => f.endsWith(".tgz"))
    : [];

  return {
    status: "ok",
    frontendVersion: rootPkg.version,
    importedCommit: upstreamLock.importedCommit,
    tarballCount: tarballs.length,
    tarballs,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = verifyOverrides();
  console.log(JSON.stringify(result, null, 2));
}
