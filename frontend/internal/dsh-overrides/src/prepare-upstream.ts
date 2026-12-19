import { ensureDir, readJSON, readPackageJson, runCommand } from "@eap/node-utils";
import { spawnSync } from "node:child_process";
import { existsSync, renameSync } from "node:fs";
import { join, resolve } from "node:path";
import { FRONTEND_ROOT, HARNESS_DIR, HARNESS_DIST_NPM, OVERRIDES_MANIFEST } from "./paths.ts";
import { runSyncTarballs } from "./sync-tarballs.ts";
import { runVerifyOverrides } from "./verify-overrides.ts";

const RUNTIME_ALIGNMENT_PACKAGES = [
  "@deepseek-ai/dsh-api-gateway",
  "@deepseek-ai/dsh-api-remotes",
  "@deepseek-ai/dsh-client-locale",
  "@deepseek-ai/dsh-client-modules",
  "@deepseek-ai/dsh-client-store",
  "@deepseek-ai/dsh-package-manifest",
  "@deepseek-ai/dsh-typert-registry",
];

function listHarnessWorkspacePackages(): Set<string> | undefined {
  const res = spawnSync("pnpm", ["ls", "-r", "--depth", "-1", "--json"], {
    cwd: HARNESS_DIR,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (res.status !== 0 || !res.stdout) return undefined;
  try {
    const rows = JSON.parse(res.stdout) as Array<{ name?: string }>;
    return new Set(rows.map((r) => r.name).filter((name): name is string => Boolean(name)));
  } catch {
    return undefined;
  }
}

function resolveTargetPackages(explicitPackages: readonly string[] | undefined): string[] {
  if (explicitPackages !== undefined) return [...explicitPackages];
  const manifest = existsSync(OVERRIDES_MANIFEST)
    ? readJSON<Record<string, unknown>>(OVERRIDES_MANIFEST)
    : {};
  const candidates = [
    ...new Set([...RUNTIME_ALIGNMENT_PACKAGES, ...Object.keys(manifest)]),
  ].toSorted();
  const available = listHarnessWorkspacePackages();
  return available === undefined ? candidates : candidates.filter((pkg) => available.has(pkg));
}

export async function runPrepareUpstream(rawArgs: readonly string[] = []): Promise<void> {
  const flags = new Set(rawArgs);
  const skipInstall = flags.has("--skip-install");
  const packOnly = flags.has("--pack-only");
  const syncAfter = flags.has("--sync");
  const installAfter = flags.has("--install");

  let explicitPackages: string[] | undefined;
  for (let i = 0; i < rawArgs.length; i += 1) {
    const arg = rawArgs[i];
    const nextArg = rawArgs[i + 1];
    if (arg === "--packages" && nextArg) {
      explicitPackages = nextArg
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg?.startsWith("--packages=")) {
      explicitPackages = arg
        .slice("--packages=".length)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  const selective = flags.has("--selective") || explicitPackages !== undefined;

  if (!existsSync(resolve(HARNESS_DIR, "package.json"))) {
    throw new Error(`prepare-upstream: missing deepseek-harness submodule at ${HARNESS_DIR}`);
  }

  if (!skipInstall && !packOnly) {
    runCommand("pnpm", ["install", "--frozen-lockfile"], { cwd: HARNESS_DIR });
  }

  if (selective) {
    const targets = resolveTargetPackages(explicitPackages);
    if (!packOnly) {
      runCommand("pnpm", ["run", "build:lib:host"], {
        cwd: HARNESS_DIR,
        env: { DSH_BUILD_CLIENT_PROFILE: "official" },
      });
      if (targets.includes("@deepseek-ai/dsh-api-remotes")) {
        runCommand(
          "pnpm",
          [
            "--filter",
            "@deepseek-ai/dsh-api-remotes",
            "exec",
            "tsdown",
            "--config-loader",
            "native",
            "--env.DSH_BUILD_FACE",
            "client",
          ],
          {
            cwd: HARNESS_DIR,
            env: { DSH_BUILD_CLIENT_PROFILE: "official", DSH_BUILD_FACE: "client" },
          },
        );
      }
    }
    ensureDir(HARNESS_DIST_NPM);
    const filterArgs = targets.flatMap((pkg) => ["--filter", pkg]);
    runCommand("pnpm", [...filterArgs, "pack", "--pack-destination", HARNESS_DIST_NPM], {
      cwd: HARNESS_DIR,
    });

    const { version } = readPackageJson<{ version: string }>(FRONTEND_ROOT);
    // pnpm pack writes `@scope+pkg@ver.tgz` or `scope-pkg-ver.tgz`; normalize `@` if present
    for (const pkg of targets) {
      const unscoped = pkg.slice("@deepseek-ai/".length);
      const expected = join(HARNESS_DIST_NPM, `deepseek-ai-${unscoped}-${version}.tgz`);
      const pnpmNamed = join(HARNESS_DIST_NPM, `deepseek-ai-${unscoped}@${version}.tgz`);
      if (!existsSync(expected) && existsSync(pnpmNamed)) {
        renameSync(pnpmNamed, expected);
      }
    }
  } else {
    if (!packOnly) {
      runCommand("pnpm", ["run", "build"], {
        cwd: HARNESS_DIR,
        env: { DSH_BUILD_CLIENT_PROFILE: "official" },
      });
    }
    runCommand("pnpm", ["run", "release:pack", "--family", "dsh"], { cwd: HARNESS_DIR });
  }

  if (syncAfter) {
    await runSyncTarballs(["--write"]);
    runVerifyOverrides();
  }

  if (installAfter) {
    runCommand("pnpm", ["install"], { cwd: FRONTEND_ROOT });
  }
}
