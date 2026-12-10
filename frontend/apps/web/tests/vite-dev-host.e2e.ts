/** Vite dev server (`vp dev`) with DSH_WEB_DEV_HOST proxy and __DSH_BOOT__ injection. */

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createServer as createNetServer } from "node:net";
import { execa } from "execa";
import { chromium } from "playwright";
import { afterEach, describe, expect, it } from "vite-plus/test";

const WEB_ROOT = fileURLToPath(new URL("..", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

async function freePort(): Promise<number> {
  const server = createNetServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("port probe returned no address");
  }
  await new Promise<void>((resolve, reject) =>
    server.close((error) => {
      if (error === undefined) resolve();
      else reject(error);
    }),
  );
  return address.port;
}

async function waitForHttp(url: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.status > 0) return;
    } catch {
      // Server not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

describe("Vite dev server with DSH_WEB_DEV_HOST", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop();
      if (cleanup !== undefined) await cleanup();
    }
  });

  it("serves index.html with Host-injected __DSH_BOOT__ and proxies /api and /plugins", async () => {
    const mockHost = createServer((req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (url.pathname === "/__dsh_dev_index__") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(
          '<!doctype html><html><head><script>globalThis["__DSH_BOOT__"] = {"rev":"dev-test","entries":[],"batches":[]}</script></head>' +
            '<body><script>(globalThis.__DSH_BOOT_READY__ ??= Promise.withResolvers()).resolve()</script></body></html>',
        );
        return;
      }
      if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/plugins/")) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ proxied: url.pathname }));
        return;
      }
      res.writeHead(404);
      res.end("not found");
    });

    await new Promise<void>((resolve) => mockHost.listen(0, "127.0.0.1", resolve));
    const hostAddress = mockHost.address();
    if (hostAddress === null || typeof hostAddress === "string") {
      throw new Error("mock host failed to bind");
    }
    const hostOrigin = `http://127.0.0.1:${String(hostAddress.port)}`;
    cleanups.push(
      () =>
        new Promise<void>((resolve, reject) => {
          mockHost.closeAllConnections();
          mockHost.close((error) => {
            if (error === undefined) resolve();
            else reject(error);
          });
        }),
    );

    const vitePort = await freePort();
    const viteProc = execa(
      join(WEB_ROOT, "node_modules/.bin/vp"),
      ["dev", "--host", "127.0.0.1", "--port", String(vitePort), "--strictPort"],
      {
        cwd: WEB_ROOT,
        reject: false,
        env: {
          ...process.env,
          DSH_WEB_DEV_HOST: hostOrigin,
        },
      },
    );
    cleanups.push(async () => {
      if (process.platform === "win32" && viteProc.pid !== undefined) {
        await execa("taskkill", ["/pid", String(viteProc.pid), "/T", "/F"], { reject: false });
      } else {
        viteProc.kill("SIGKILL");
      }
      await viteProc.catch(() => {});
    });

    const viteOrigin = `http://127.0.0.1:${String(vitePort)}`;
    await waitForHttp(`${viteOrigin}/src/main.ts`);

    const mainResponse = await fetch(`${viteOrigin}/src/main.ts`);
    expect(mainResponse.status).toBe(200);
    const mainJs = await mainResponse.text();
    expect(mainJs).toContain("AppWebEntry");

    const indexResponse = await fetch(`${viteOrigin}/`);
    expect(indexResponse.status).toBe(200);
    const html = await indexResponse.text();
    expect(html).toContain("/@vite/client");
    expect(html).toContain("/src/main.ts");
    expect(html).toContain('globalThis["__DSH_BOOT__"]');
    expect(html).toContain("__DSH_BOOT_READY__");

    const apiResponse = await fetch(`${viteOrigin}/api/health`);
    expect(apiResponse.status).toBe(200);
    expect(await apiResponse.json()).toEqual({ proxied: "/api/health" });

    const pluginResponse = await fetch(`${viteOrigin}/plugins/test.js`);
    expect(pluginResponse.status).toBe(200);
    expect(await pluginResponse.json()).toEqual({ proxied: "/plugins/test.js" });
  }, 30_000);

  it("boots the real Vue UI in Chromium through vp run dev:web without pre-building", async () => {
    const home = await mkdtemp(join(tmpdir(), "dsh-dev-web-pw-"));
    cleanups.push(async () => {
      await rm(home, { recursive: true, force: true });
    });

    const devProc = execa("vp", ["run", "dev:web"], {
      cwd: REPO_ROOT,
      reject: false,
      env: {
        ...process.env,
        DSH_HOME: home,
      },
    });
    cleanups.push(async () => {
      if (process.platform === "win32" && devProc.pid !== undefined) {
        await execa("taskkill", ["/pid", String(devProc.pid), "/T", "/F"], { reject: false });
      } else {
        devProc.kill("SIGTERM");
      }
      await devProc.catch(() => {});
    });

    let output = "";
    devProc.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    devProc.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });

    const deadline = Date.now() + 45_000;
    let token: string | undefined;
    while (Date.now() < deadline) {
      const tokenMatch = /\?token=([^\s\r\n]+)/u.exec(output);
      if (tokenMatch !== null) token = tokenMatch[1];
      if (token !== undefined && output.includes("5173")) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(token).toBeDefined();

    const viteOrigin = "http://127.0.0.1:5173";
    await waitForHttp(`${viteOrigin}/src/main.ts`, 20_000);

    const unauth = await fetch(`${viteOrigin}/`);
    expect(unauth.status).toBe(401);

    const browser = await chromium.launch();
    cleanups.push(async () => {
      await browser.close();
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") {
        consoleErrors.push(`[${msg.type()}] ${msg.text()}`);
      }
    });

    await page.goto(`${viteOrigin}/?token=${token!}`);
    try {
      await page.locator("[data-composer-input]").waitFor({ timeout: 25_000 });
    } catch (error) {
      const text = await page.evaluate(() => document.body?.innerText ?? "");
      const url = page.url();
      throw new Error(
        `UI did not mount at ${url}\nbody: ${text.slice(0, 500)}\npageErrors: ${JSON.stringify(pageErrors)}\nconsole: ${JSON.stringify(consoleErrors.slice(0, 15))}`,
        { cause: error },
      );
    }

    const bootInfo = await page.evaluate(() => {
      const boot = (globalThis as { __DSH_BOOT__?: { entries?: unknown[] } }).__DSH_BOOT__;
      return {
        hasBoot: boot !== undefined,
        entryCount: boot?.entries?.length ?? 0,
      };
    });
    expect(bootInfo.hasBoot).toBe(true);
    expect(bootInfo.entryCount).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
  }, 90_000);
});
