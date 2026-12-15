import { runDevDesktop } from "./dev-desktop.ts";
import { runDevWeb } from "./dev-web.ts";

function printHelp(): void {
  process.stdout.write(`dsh-pack - internal DSH workspace CLI

Usage:
  dsh-pack <command> [options]

Commands:
  dev           Start the dsh web host and Vite dev server
  dev-desktop   Build and launch the Electron desktop shell
`);
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "-h" || command === "--help") {
    printHelp();
    return;
  }

  switch (command) {
    case "dev":
      await runDevWeb(rest);
      return;
    case "dev-desktop":
      await runDevDesktop(rest);
      return;
    default:
      process.stderr.write(`dsh-pack: unknown command "${command}"\n\n`);
      printHelp();
      process.exitCode = 1;
  }
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
