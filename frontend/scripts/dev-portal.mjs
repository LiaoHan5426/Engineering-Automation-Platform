import { spawn } from "node:child_process";
import readline from "node:readline";

const isUiMode = process.argv.includes("--ui");

const SERVICES = [
  { name: "portal", dir: "portals/portal", script: isUiMode ? "dev:ui" : "dev" },
  { name: "console", dir: "modules/console", script: "dev" },
  { name: "admin", dir: "modules/admin", script: "dev" },
  { name: "workspace", dir: "modules/workspace", script: "dev" },
  { name: "website", dir: "modules/website", script: "dev" },
];

const padLen = Math.max(...SERVICES.map((s) => s.name.length));
const children = [];
let shuttingDown = false;

function prefixStream(stream, label, target) {
  if (!stream) return;
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  rl.on("line", (line) => {
    target.write(`${label} ${line}\n`);
  });
}

function killChildTree(child) {
  if (!child.pid || child.killed) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  process.stdout.write("\n正在停止全部门户服务...\n");
  for (const child of children) {
    killChildTree(child);
  }
  setTimeout(() => process.exit(exitCode), 150);
}

process.stdout.write(
  `启动门户多模块开发服务 (${isUiMode ? "dev:ui" : "dev:portal"}) — 输入 q 回车或按 Ctrl+C 退出\n`,
);

for (const svc of SERVICES) {
  const label = `[${svc.name}]`.padEnd(padLen + 2, " ");
  const child =
    process.platform === "win32"
      ? spawn("cmd.exe", ["/c", "vp", "-C", svc.dir, "run", svc.script], {
          stdio: ["ignore", "pipe", "pipe"],
        })
      : spawn("vp", ["-C", svc.dir, "run", svc.script], {
          stdio: ["ignore", "pipe", "pipe"],
        });
  children.push(child);
  prefixStream(child.stdout, label, process.stdout);
  prefixStream(child.stderr, label, process.stderr);
  child.on("exit", (code) => {
    if (!shuttingDown && code && code !== 0) {
      process.stderr.write(`${label} 异常退出 (code=${code})\n`);
      shutdown(code);
    }
  });
}

if (process.stdin.readable) {
  const stdinRl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  stdinRl.on("line", (line) => {
    const cmd = line.trim().toLowerCase();
    if (cmd === "q" || cmd === "quit" || cmd === "exit") {
      stdinRl.close();
      shutdown(0);
    }
  });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
