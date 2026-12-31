import { runDiffBaseline } from "./diff-baseline.ts";
import { runOverlays } from "./overlay.ts";
import { runRetire } from "./retire.ts";
import { fileURLToPath } from "node:url";
import { runAliases } from "./aliases.ts";
import { runPrepareUpstream } from "./prepare-upstream.ts";
import { runParallel } from "./run-parallel.ts";
import { runSyncDesktopHarness } from "./sync-desktop-harness.ts";
import { runSyncTarballs } from "./sync-tarballs.ts";
import { runSyncScripts } from "./sync-scripts.ts";
import { runUpgradeBaseline, upgradeArgs } from "./upgrade-baseline.ts";
import { runVerifyOverrides } from "./verify-overrides.ts";

function printHelp(): void {
  process.stdout.write(`dsh-overrides - internal DSH build-overrides CLI

Usage:
  dsh-overrides <command> [options]

Commands:
  aliases <target>      Preview retired compiler aliases [--apply <digest>]
  retire <dir> <target> Preview retired package move [--apply <digest>]
  upgrade <version>     Preview a release; pass --apply to import it
  overlays <from> <to>  Read-only Vue overlay comparison [--check] [--details]
  overlays              [--from ref] [--tag ref] [--check | --write] [--details]
  diff-baseline         Show upstream diff between current lock and a target tag
  prepare-upstream      Build and pack deepseek-harness packages into dist/npm
  run-parallel          Run commands in parallel with prefixed output
  sync-desktop-harness  Align deepseek-harness checkout and rebuild host/desktop libs
  sync-tarballs         Sync or check build-overrides/tarballs and pnpm-workspace.yaml
  sync-scripts          Preview pinned script copies, or apply with --write
  upgrade-baseline      Preview a tag/version with advanced flags; --apply imports it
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
    case "aliases":
      runAliases(rest);
      return;
    case "retire":
      runRetire(rest);
      return;
    case "upgrade":
      await runUpgradeBaseline(upgradeArgs(rest), fileURLToPath(import.meta.url));
      return;
    case "overlays":
      runOverlays(rest);
      return;
    case "sync-scripts":
      runSyncScripts(rest);
      return;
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
      await runUpgradeBaseline(rest, fileURLToPath(import.meta.url));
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
