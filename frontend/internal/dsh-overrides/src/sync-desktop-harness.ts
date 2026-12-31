import { execGit, readJSON, runCommand } from "@eap/node-utils";
import { existsSync } from "node:fs";
import { HARNESS_DIR, UPSTREAM_LOCK } from "./paths.ts";
import { assertCleanHarness } from "./harness-state.ts";

export function runSyncDesktopHarness(): void {
  if (!existsSync(HARNESS_DIR)) {
    throw new Error(`desktop:sync-harness: missing checkout at ${HARNESS_DIR}`);
  }

  const lock = readJSON<{ importedCommit?: string }>(UPSTREAM_LOCK);
  const targetCommit = lock.importedCommit;
  if (typeof targetCommit !== "string" || !/^[a-f0-9]{40}$/.test(targetCommit)) {
    throw new Error("desktop:sync-harness: expected a full importedCommit in upstream-lock.json");
  }

  const currentHead = execGit(HARNESS_DIR, ["rev-parse", "HEAD"]);
  if (currentHead !== targetCommit) {
    assertCleanHarness("desktop:sync-harness");
    process.stdout.write(`Checking out deepseek-harness ${targetCommit.slice(0, 10)}...\n`);
    execGit(HARNESS_DIR, ["checkout", "--detach", targetCommit]);
  } else {
    process.stdout.write(`deepseek-harness already at ${targetCommit.slice(0, 10)}.\n`);
  }

  process.stdout.write("Building deepseek-harness host libraries and desktop bundles...\n");
  runCommand("pnpm", ["--config.verifyDepsBeforeRun=false", "run", "build:lib:host"], {
    cwd: HARNESS_DIR,
  });
}
