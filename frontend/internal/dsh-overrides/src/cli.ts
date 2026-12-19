import { runDiffBaseline } from "./diff-baseline.ts";
import { runPrepareUpstream } from "./prepare-upstream.ts";
import { runParallel } from "./run-parallel.ts";
import { runSyncDesktopHarness } from "./sync-desktop-harness.ts";
import { runSyncTarballs } from "./sync-tarballs.ts";
import { runUpgradeBaseline } from "./upgrade-baseline.ts";
import { runVerifyOverrides } from "./verify-overrides.ts";

function printHelp(): void {
  process.stdout.write(`dsh-overrides - internal DSH build-overrides CLI

Usage:
  dsh-overrides <command> [options]

Commands:
  diff-baseline         Show upstream diff between current lock and a target tag
  prepare-upstream      Build and pack deepseek-harness packages into dist/npm
  run-parallel          Run commands in parallel with prefixed output
  sync-desktop-harness  Align deepseek-harness checkout and rebuild host/desktop libs
  sync-tarballs         Sync or check build-overrides/tarballs and pnpm-workspace.yaml
  upgrade-baseline      Upgrade frontend baseline against a deepseek-harness tag/version
  verify-overrides      Verify hybrid tarballs and version alignment
`);
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "-h" || command === "--help") {
    printHelp();
    return;
  }

  switch (command) {
    case "diff-baseline":
      runDiffBaseline(rest);
      return;
    case "prepare-upstream":
      await runPrepareUpstream(rest);
      return;
    case "run-parallel":
      await runParallel(rest);
      return;
    case "sync-desktop-harness":
      runSyncDesktopHarness();
      return;
    case "sync-tarballs":
      await runSyncTarballs(rest);
      return;
    case "upgrade-baseline":
      await runUpgradeBaseline(rest);
      return;
    case "verify-overrides":
      runVerifyOverrides();
      return;
    default:
      process.stderr.write(`dsh-overrides: unknown command "${command}"\n\n`);
      printHelp();
      process.exitCode = 1;
  }
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
