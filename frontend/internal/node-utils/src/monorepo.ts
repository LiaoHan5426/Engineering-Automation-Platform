import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { getPackages, getPackagesSync } from "@manypkg/get-packages";

export { getPackages, getPackagesSync };

/** Walk upwards from `startDir` to locate the workspace root containing `pnpm-workspace.yaml`. */
export function findMonorepoRoot(startDir: string = process.cwd()): string {
  let current = resolve(startDir);
  while (true) {
    if (existsSync(resolve(current, "pnpm-workspace.yaml"))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      throw new Error(`findMonorepoRoot: could not locate pnpm-workspace.yaml from ${startDir}`);
    }
    current = parent;
  }
}

export interface FrontendWorkspacePaths {
  frontendRoot: string;
  repoRoot: string;
  harnessDir: string;
  harnessDistNpm: string;
  tarballsDir: string;
  workspaceYaml: string;
  upstreamLock: string;
  overridesManifest: string;
}

/** Resolve standard DSH frontend & harness paths from any module inside `frontend/`. */
export function resolveFrontendPaths(startDir?: string): FrontendWorkspacePaths {
  const frontendRoot = findMonorepoRoot(startDir);
  const repoRoot = resolve(frontendRoot, "..");
  const harnessDir = resolve(repoRoot, "deepseek-harness");
  return {
    frontendRoot,
    repoRoot,
    harnessDir,
    harnessDistNpm: resolve(harnessDir, "dist/npm"),
    tarballsDir: resolve(frontendRoot, "build-overrides/tarballs"),
    workspaceYaml: resolve(frontendRoot, "pnpm-workspace.yaml"),
    upstreamLock: resolve(frontendRoot, "upstream-lock.json"),
    overridesManifest: resolve(frontendRoot, "build-overrides/overrides-manifest.json"),
  };
}
