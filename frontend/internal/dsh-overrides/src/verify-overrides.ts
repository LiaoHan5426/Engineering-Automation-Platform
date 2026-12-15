import { readJSON } from "@eap/node-utils";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { FRONTEND_ROOT } from "./paths.ts";

export interface VerifyOverridesResult {
  status: "ok";
  frontendVersion: string;
  importedCommit: string;
  tarballCount: number;
  tarballs: string[];
}

export function verifyOverrides(frontendRoot: string = FRONTEND_ROOT): VerifyOverridesResult {
  const rootPkg = readJSON<{ version: string }>(join(frontendRoot, "package.json"));
  const upstreamLock = readJSON<{ importedCommit: string }>(
    join(frontendRoot, "upstream-lock.json"),
  );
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

export function runVerifyOverrides(): void {
  const result = verifyOverrides();
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}
