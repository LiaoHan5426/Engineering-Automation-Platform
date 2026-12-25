/**
 * Unified Vite+ dev entrypoint (`vpr dev` / `vp run dev` from `frontend/`).
 * Starts the real `dsh web` Host (with `dev-web-host.patch.yml`) on a free loopback port,
 * waits for it to listen, then launches `vp dev` in `apps/web` with `DSH_WEB_DEV_HOST`.
 */
import { loadFrontendEnv, resolveFrontendPaths } from "@eap/node-utils";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createConnection, createServer as createNetServer } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execa } from "@eap/node-utils";

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, "..");
const { frontendRoot: FRONTEND_ROOT } = resolveFrontendPaths(HERE);
const WEB_ROOT = resolve(FRONTEND_ROOT, "apps/web");
const DSH_BIN = resolve(
  FRONTEND_ROOT,
  process.platform === "win32" ? "node_modules/.bin/dsh.cmd" : "node_modules/.bin/dsh",
);
const PATCH_PATH = resolve(PACKAGE_ROOT, "dev-web-host.patch.yml");

const REQUIRED_WEB_ARTIFACTS = [
  "dsh-packages/client/web/lib/index.js",
  "dsh-packages/client/ui-theme/lib/styles/brand-font.css",
  "dsh-packages/client/ui-plugin-manager/lib/typert.host.js",
  "dsh-packages/client/remote-connection/lib/typert.host.js",
] as const;

async function ensureWebArtifactsReady(): Promise<void> {
  const missing = REQUIRED_WEB_ARTIFACTS.filter((rel) => !existsSync(resolve(FRONTEND_ROOT, rel)));
  if (missing.length === 0) return;
  process.stdout.write(
    `dev-web: missing workspace artifacts (${missing.join(", ")}), running \`vp run -r stub\`...\n`,
  );
  await execa("vp", ["run", "-r", "stub"], {
    cwd: FRONTEND_ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

async function freePort(): Promise<number> {
  const srv = createNetServer();
  await new Promise<void>((res, rej) => {
    srv.once("error", rej);
    srv.listen(0, "127.0.0.1", res);
  });
  const addr = srv.address();
  if (addr === null || typeof addr === "string") throw new Error("Failed to reserve loopback port");
  await new Promise<void>((res, rej) => srv.close((e) => (e ? rej(e) : res())));
  return addr.port;
}

async function waitForTcpPort(port: number, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await new Promise<boolean>((res) => {
      const sock = createConnection({ host: "127.0.0.1", port });
      sock.once("connect", () => {
        sock.destroy();
        res(true);
      });
      sock.once("error", () => {
        sock.destroy();
        res(false);
      });
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`dev-web: timed out waiting for dsh web on 127.0.0.1:${String(port)}`);
}

function resolveVitePort(args: readonly string[]): number {
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--port" && args[i + 1]) return Number(args[i + 1]) || 5173;
    if (a?.startsWith("--port=")) return Number(a.slice("--port=".length)) || 5173;
  }
  return 5173;
}

export async function runDevWeb(
  passthroughArgs: readonly string[] = process.argv.slice(2),
): Promise<void> {
  loadFrontendEnv(FRONTEND_ROOT, "dev");
  await ensureWebArtifactsReady();
  if (process.env.DSH_HOME) {
    process.stdout.write(`dev-web: DSH_HOME=${process.env.DSH_HOME}\n`);
    const webProfilePkg = resolve(process.env.DSH_HOME, "profiles/web/package.json");
    if (existsSync(webProfilePkg)) {
      const pkg = JSON.parse(readFileSync(webProfilePkg, "utf8")) as {
        dsh?: { profile?: { bundles?: string[] } };
      };
      const bundles = pkg.dsh?.profile?.bundles;
      if (Array.isArray(bundles) && !bundles.includes("@deepseek-ai/dsh-bundle-web-app-vue")) {
        bundles.push("@deepseek-ai/dsh-bundle-web-app-vue");
        writeFileSync(webProfilePkg, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
      }
    }
  }
  const vitePort = resolveVitePort(passthroughArgs);
  let hostOrigin = process.env.DSH_WEB_DEV_HOST?.trim();
  let devToken = process.env.DSH_WEB_DEV_TOKEN?.trim() ?? "";
  let hostProc: ReturnType<typeof execa> | undefined;

  if (!hostOrigin) {
    const hostPort = await freePort();
    hostOrigin = `http://127.0.0.1:${String(hostPort)}`;
    let resolveToken: (() => void) | undefined;
    const tokenReady = new Promise<void>((resolveReady) => {
      resolveToken = resolveReady;
    });
    hostProc = execa(
      DSH_BIN,
      [
        "--profile",
        "web",
        "--patch",
        PATCH_PATH,
        "--host",
        "127.0.0.1",
        "--port",
        String(hostPort),
        "--trusted-host",
        `127.0.0.1:${String(vitePort)}`,
        "--trusted-host",
        `localhost:${String(vitePort)}`,
        "--no-open",
      ],
      {
        cwd: FRONTEND_ROOT,
        stdio: ["inherit", "pipe", "inherit"],
        shell: process.platform === "win32",
      },
    );
    hostProc.stdout?.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      const m = /\?token=([^\s\r\n]+)/u.exec(text);
      if (m?.[1]) {
        devToken = m[1];
        resolveToken?.();
      }
      const filtered = text
        .split(/\r?\n/u)
        .filter((line) => !/^dsh web:\s+https?:\/\//u.test(line.trim()))
        .join("\n");
      if (filtered.trim() !== "") {
        process.stdout.write(`${filtered}\n`);
      }
    });
    await waitForTcpPort(hostPort);
    await Promise.race([tokenReady, new Promise<void>((r) => setTimeout(r, 1000))]);
  }

  const hasHost = passthroughArgs.some((a) => a === "--host" || a.startsWith("--host="));
  const viteProc = execa(
    "vp",
    ["dev", ...(hasHost ? [] : ["--host", "127.0.0.1"]), ...passthroughArgs],
    {
      cwd: WEB_ROOT,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...process.env,
        DSH_WEB_DEV_HOST: hostOrigin,
        ...(devToken !== "" ? { DSH_WEB_DEV_TOKEN: devToken } : {}),
      },
    },
  );

  const stop = (signal: NodeJS.Signals) => {
    viteProc.kill(signal);
    hostProc?.kill(signal);
  };
  process.once("SIGINT", () => stop("SIGINT"));
  process.once("SIGTERM", () => stop("SIGTERM"));

  const result = await viteProc;
  hostProc?.kill("SIGTERM");
  process.exit(result.exitCode ?? 0);
}
