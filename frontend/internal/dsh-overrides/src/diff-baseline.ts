import { execGit, readJSON, runCommand } from "@eap/node-utils";
import { HARNESS_DIR, UPSTREAM_LOCK } from "./paths.ts";

const CLIENT_PACKAGE_ROOTS = [
  "packages/client",
  "packages/extensions",
  "packages/experimental",
  "packages/account",
] as const;

const TARBALL_PACKAGE_DIRS = [
  "packages/api/gateway",
  "packages/api/remotes",
  "packages/client/locale",
  "packages/client/modules",
  "packages/client/store",
  "packages/client/ui-session-status",
  "packages/client/ui-settings",
  "packages/core/package-manifest",
  "packages/typert/registry",
] as const;

function hasCommit(ref: string): boolean {
  try {
    execGit(HARNESS_DIR, ["rev-parse", "--verify", `${ref}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}

export function ensureHarnessRef(ref: string, forceFetch = false): string {
  if (forceFetch || !hasCommit(ref)) {
    process.stdout.write(`Fetching ${ref} in deepseek-harness...\n`);
    runCommand("git", ["-c", "http.proxy=http://127.0.0.1:10809", "fetch", "--tags", "origin"], {
      cwd: HARNESS_DIR,
    });
  }
  return execGit(HARNESS_DIR, ["rev-parse", "--verify", `${ref}^{commit}`]);
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function printBaselineDiff(fromCommit: string, toCommit: string): void {
  if (fromCommit === toCommit) {
    process.stdout.write(
      `baseline-diff: ${fromCommit.slice(0, 10)} == ${toCommit.slice(0, 10)} (no changes).\n`,
    );
    return;
  }

  const commitCount = execGit(HARNESS_DIR, ["rev-list", "--count", `${fromCommit}..${toCommit}`]);
  process.stdout.write(
    `baseline-diff: ${fromCommit.slice(0, 10)} -> ${toCommit.slice(0, 10)} (${commitCount} commit(s))\n`,
  );

  const clientFiles = splitLines(
    execGit(HARNESS_DIR, [
      "diff",
      "--name-only",
      `${fromCommit}..${toCommit}`,
      "--",
      ...CLIENT_PACKAGE_ROOTS,
    ]),
  ).filter((f) => f.includes("/src/client/"));
  process.stdout.write(`  src/client/ changes (${clientFiles.length}):\n`);
  for (const file of clientFiles) {
    process.stdout.write(`    - ${file}\n`);
  }

  const tarballFiles = splitLines(
    execGit(HARNESS_DIR, [
      "diff",
      "--name-only",
      `${fromCommit}..${toCommit}`,
      "--",
      ...TARBALL_PACKAGE_DIRS,
    ]),
  ).filter((f) => !f.endsWith("/package.json"));
  process.stdout.write(`  tarball package source changes (${tarballFiles.length}):\n`);
  for (const file of tarballFiles.slice(0, 30)) {
    process.stdout.write(`    - ${file}\n`);
  }
  if (tarballFiles.length > 30) {
    process.stdout.write(`    ... and ${tarballFiles.length - 30} more\n`);
  }

  const lockChanged =
    splitLines(
      execGit(HARNESS_DIR, [
        "diff",
        "--name-only",
        `${fromCommit}..${toCommit}`,
        "--",
        "pnpm-lock.yaml",
      ]),
    ).length > 0;
  process.stdout.write(`  upstream pnpm-lock.yaml changed: ${lockChanged ? "yes" : "no"}\n`);
}

export function runDiffBaseline(rawArgs: readonly string[] = []): void {
  let tag: string | undefined;
  let fromRef: string | undefined;
  let forceFetch = false;

  for (let i = 0; i < rawArgs.length; i += 1) {
    const arg = rawArgs[i];
    if (arg === "--tag" && rawArgs[i + 1]) tag = rawArgs[++i];
    else if (arg?.startsWith("--tag=")) tag = arg.slice("--tag=".length);
    else if (arg === "--from" && rawArgs[i + 1]) fromRef = rawArgs[++i];
    else if (arg?.startsWith("--from=")) fromRef = arg.slice("--from=".length);
    else if (arg === "--fetch") forceFetch = true;
  }

  const lock = readJSON<{ importedCommit: string }>(UPSTREAM_LOCK);
  const fromCommit = fromRef ? ensureHarnessRef(fromRef, false) : lock.importedCommit;
  const toCommit = tag
    ? ensureHarnessRef(tag, forceFetch)
    : execGit(HARNESS_DIR, ["rev-parse", "HEAD"]);
  printBaselineDiff(fromCommit, toCommit);
}
