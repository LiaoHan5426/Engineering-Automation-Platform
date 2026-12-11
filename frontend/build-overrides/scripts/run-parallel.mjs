#!/usr/bin/env node
/**
 * Run multiple shell commands in parallel, streaming prefixed output and failing
 * fast if any command exits non-zero (modeled on `dsh-desktop/scripts/run-parallel.mjs`).
 *
 * Usage:
 *   node build-overrides/scripts/run-parallel.mjs "vp run tarballs:check" "vp run typecheck"
 */
import { spawn } from "node:child_process";

const commands = process.argv.slice(2).filter(Boolean);
if (commands.length === 0) {
  console.error("usage: node build-overrides/scripts/run-parallel.mjs <cmd1> <cmd2> ...");
  process.exit(1);
}

function prefixStream(stream, label, write) {
  let buf = "";
  stream.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let nl;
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

const children = [];
let failed = false;

const results = await Promise.all(
  commands.map(
    (cmd, index) =>
      new Promise((resolve) => {
        const label = cmd.replace(/^vp run\s+/, "").slice(0, 28) || `task-${index + 1}`;
        const child = spawn(cmd, {
          shell: true,
          stdio: ["ignore", "pipe", "pipe"],
          env: { ...process.env, FORCE_COLOR: "0" },
        });
        children.push(child);
        prefixStream(child.stdout, label, (s) => process.stdout.write(s));
        prefixStream(child.stderr, label, (s) => process.stderr.write(s));
        child.on("exit", (code) => {
          const exitCode = code ?? 1;
          if (exitCode !== 0 && !failed) {
            failed = true;
            for (const other of children) {
              if (other !== child && !other.killed) {
                try {
                  other.kill("SIGTERM");
                } catch {}
              }
            }
          }
          resolve({ cmd, exitCode });
        });
      }),
  ),
);

const firstFailure = results.find((r) => r.exitCode !== 0);
if (firstFailure) {
  console.error(`run-parallel: failed (${firstFailure.exitCode}): ${firstFailure.cmd}`);
  process.exit(firstFailure.exitCode);
}
