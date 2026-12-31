import { execGit, readJSON, runCommand } from "@eap/node-utils";
import { HARNESS_DIR, UPSTREAM_LOCK } from "./paths.ts";
import { reviewBase, tarballPolicy } from "./policy.ts";
import { syncCatalog } from "./catalog-delta.ts";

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

export function classifyPackageChanges(lines: readonly string[]) {
  const lifecycle: string[] = [];
  const transfers: string[] = [];
  const tests: string[] = [];
  const manifest = /^packages\/[^/]+\/[^/]+\/package\.json$/;
  const testPath = /\/(?:tests?|__tests__)\/|\.(?:spec|test)\.[cm]?[jt]sx?$/;
  for (const line of lines) {
    const [status, path, target] = line.split("\t");
    if (!path || !status) continue;
    if (testPath.test(path) || (target && testPath.test(target))) tests.push(line);
    if (status.startsWith("R") && target) {
      // Git similarity is not package identity. Only source moves suggest a split.
      if (manifest.test(path)) lifecycle.push(`D\t${path}`);
      if (manifest.test(target)) lifecycle.push(`A\t${target}`);
      if (
        !manifest.test(path) &&
        !manifest.test(target) &&
        path.split("/", 3).join("/") !== target.split("/", 3).join("/")
      ) {
        transfers.push(line);
      }
    } else if ((status === "A" || status === "D") && manifest.test(path)) {
      lifecycle.push(line);
    }
  }
  return { lifecycle, transfers, tests };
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
    execGit(HARNESS_DIR, ["diff", "--name-only", `${fromCommit}..${toCommit}`, "--", "packages/"]),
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
      ...tarballPolicy().map((item) => item.dir),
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

  const changes = classifyPackageChanges(
    splitLines(
      execGit(HARNESS_DIR, [
        "diff",
        "--name-status",
        "-M",
        `${fromCommit}..${toCommit}`,
        "--",
        "packages/",
      ]),
    ),
  );
  for (const [label, entries] of [
    ["upstream package additions/removals", changes.lifecycle],
    ["cross-package moves (review possible splits)", changes.transfers],
    ["upstream test changes", changes.tests],
  ] as const) {
    process.stdout.write(`  ${label} (${entries.length}):\n`);
    for (const line of entries) process.stdout.write(`    - ${line}\n`);
  }

  const vendorChanges = splitLines(
    execGit(HARNESS_DIR, [
      "diff",
      "--name-only",
      `${fromCommit}..${toCommit}`,
      "--",
      "vendor/*/package.json",
    ]),
  );
  if (vendorChanges.length > 0) {
    process.stdout.write(`  upstream vendor package.json changes (${vendorChanges.length}):\n`);
    for (const file of vendorChanges) {
      process.stdout.write(`    - ${file}\n`);
    }
  }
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

  const lock = readJSON<{ importedCommit: string; acceptedCommit?: string }>(UPSTREAM_LOCK);
  const fromCommit = fromRef ? ensureHarnessRef(fromRef, false) : reviewBase(lock);
  const toCommit = tag
    ? ensureHarnessRef(tag, forceFetch)
    : execGit(HARNESS_DIR, ["rev-parse", "HEAD"]);
  printBaselineDiff(fromCommit, toCommit);
  syncCatalog(fromCommit, toCommit);
}
