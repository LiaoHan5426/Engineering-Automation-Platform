import { execGit, readJSON, runCommand } from "@eap/node-utils";
import { existsSync } from "node:fs";
import { HARNESS_DIR, UPSTREAM_LOCK } from "./paths.ts";

export function runSyncDesktopHarness(): void {
  if (!existsSync(HARNESS_DIR)) {
    throw new Error(`desktop:sync-harness: missing checkout at ${HARNESS_DIR}`);
  }

  const lock = readJSON<{ acceptedCommit?: string }>(UPSTREAM_LOCK);
  const targetCommit = lock.acceptedCommit;
  if (typeof targetCommit !== "string" || targetCommit.length === 0) {
    throw new Error("desktop:sync-harness: upstream-lock.json has no acceptedCommit");
  }

  const currentHead = execGit(HARNESS_DIR, ["rev-parse", "HEAD"]);
  if (currentHead !== targetCommit) {
    const dirty = execGit(HARNESS_DIR, ["status", "--porcelain"]);
    if (dirty.length > 0) {
      throw new Error(
        `desktop:sync-harness: ${HARNESS_DIR} has uncommitted changes; clean or commit before switching ${currentHead.slice(0, 10)} -> ${targetCommit.slice(0, 10)}`,
      );
    }
    process.stdout.write(`Checking out deepseek-harness ${targetCommit.slice(0, 10)}...\n`);
    execGit(HARNESS_DIR, ["checkout", targetCommit]);
  } else {
    process.stdout.write(`deepseek-harness already at ${targetCommit.slice(0, 10)}.\n`);
  }

  process.stdout.write("Building deepseek-harness host libraries and desktop bundles...\n");
  runCommand("pnpm", ["--config.verifyDepsBeforeRun=false", "run", "build:lib:host"], {
    cwd: HARNESS_DIR,
  });
}
