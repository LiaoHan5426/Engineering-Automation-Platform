import { spawn } from "node:child_process";

function prefixStream(
  stream: NodeJS.ReadableStream | null,
  label: string,
  write: (text: string) => void,
): void {
  if (!stream) return;
  let buf = "";
  stream.on("data", (chunk: Buffer | string) => {
    buf += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    let nl: number;
    while ((nl = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      write(`[${label}] ${line}\n`);
    }
  });
  stream.on("end", () => {
    if (buf.length > 0) write(`[${label}] ${buf}\n`);
  });
}

export async function runParallel(rawArgs: readonly string[] = []): Promise<void> {
  const commands = rawArgs.filter(Boolean);
  if (commands.length === 0) {
    throw new Error('usage: dsh-overrides run-parallel "<cmd1>" "<cmd2>" ...');
  }

  // Independent checks must finish: killing a sibling can mask the actual failure.
  const results = await Promise.all(
    commands.map(
      (cmd, index) =>
        new Promise<{ cmd: string; exitCode: number }>((resolve) => {
          const label = cmd.replace(/^vp run\s+/, "").slice(0, 28) || `task-${index + 1}`;
          const child = spawn(cmd, {
            shell: true,
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, FORCE_COLOR: "0" },
          });
          prefixStream(child.stdout, label, (s) => process.stdout.write(s));
          prefixStream(child.stderr, label, (s) => process.stderr.write(s));
          child.once("error", (error) => process.stderr.write(`[${label}] ${error.message}\n`));
          child.once("close", (code) => resolve({ cmd, exitCode: code ?? 1 }));
        }),
    ),
  );

  const failures = results.filter((r) => r.exitCode !== 0);
  for (const failure of failures)
    console.error(`run-parallel: failed (${failure.exitCode}): ${failure.cmd}`);
  if (failures[0]) process.exitCode = failures[0].exitCode;
}
