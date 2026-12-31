import { execFileSync, spawnSync } from "node:child_process";

export interface RunCommandOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

/**
 * Run a command synchronously with inherited stdio and CI=true.
 * Exits with the child's exit code on failure.
 */
export function runCommand(
  cmd: string,
  args: readonly string[],
  options: RunCommandOptions = {},
): void {
  const result = spawnSync(cmd, args, {
    cwd: options.cwd,
    stdio: "inherit",
    // Native Node executables accept argv directly, including CLI paths containing spaces.
    shell: process.platform === "win32" && cmd !== process.execPath,
    env: {
      ...process.env,
      CI: "true",
      ...options.env,
    },
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

/** Execute a git subcommand in `cwd` and return trimmed stdout. */
export function execGit(cwd: string, args: readonly string[]): string {
  return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
}
