import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { ConfigEnv, UserConfig } from "vite-plus";
import {
  defineApplicationConfig,
  defineConfig,
  defineLibraryConfig,
  defineModuleConfig,
  definePortalConfig,
} from "../src/index.ts";

const serve: ConfigEnv = { command: "serve", mode: "development" };
const build: ConfigEnv = { command: "build", mode: "production" };

let root: string;

function write(relativePath: string, content = ""): void {
  const file = join(root, relativePath);
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, content);
}

function pluginNames(config: UserConfig): string[] {
  return (config.plugins ?? []).flat().map((plugin) => {
    return plugin !== null && typeof plugin === "object" && "name" in plugin ? plugin.name : "";
  });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "eap-vite-config-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("defineConfig auto detection", () => {
  it("treats a root without index.html as a library", async () => {
    const config = await defineConfig(async () => ({ vite: { root } }))(serve);

    expect(config.test?.environment).toBe("jsdom");
    expect(config.test?.include).toEqual(["src/**/__tests__/**/*.test.ts"]);
    expect(config.base).toBeUndefined();
    expect(pluginNames(config)).toContain("vite:vue");
  });

  it("treats a root with index.html as an application", async () => {
    write("index.html", "<!doctype html>");
    const config = await defineConfig(async () => ({ vite: { root } }))(serve);

    expect(config.base).toBe("/");
    expect(config.test).toBeUndefined();
    expect(pluginNames(config)).toContain("vite:vue");
  });

  it("lets an explicit project type win over detection", async () => {
    write("index.html", "<!doctype html>");
    const config = await defineConfig(async () => ({ vite: { root } }), "library")(serve);

    expect(config.test?.environment).toBe("jsdom");
  });
});

describe("defineLibraryConfig", () => {
  it("merges package test options after the shared defaults", async () => {
    const config = await defineLibraryConfig(async () => ({
      vite: { root, test: { setupFiles: ["./src/__tests__/setup.ts"] } },
    }))(serve);

    expect(config.test?.setupFiles).toEqual(["./src/__tests__/setup.ts"]);
    expect(config.test?.coverage).toMatchObject({
      include: ["src/**/*.{ts,vue}"],
      exclude: ["src/**/__tests__/**"],
      reportsDirectory: "./coverage",
    });
  });

  it("supports node test environments", async () => {
    const config = await defineLibraryConfig(async () => ({
      library: { testEnvironment: "node" },
      vite: { root },
    }))(serve);

    expect(config.test?.environment).toBe("node");
  });
});

describe("defineApplicationConfig environment", () => {
  it("maps VITE_BASE, VITE_PORT, VITE_DEV_HOST and VITE_PROXY", async () => {
    write(
      ".env.development",
      [
        "VITE_BASE=/portal/",
        "VITE_PORT=5170",
        "VITE_DEV_HOST=127.0.0.1",
        'VITE_PROXY={"/api/eap":"http://127.0.0.1:8080"}',
      ].join("\n"),
    );
    const config = await defineApplicationConfig(async () => ({ vite: { root } }))(serve);

    expect(config.base).toBe("/portal/");
    expect(config.server?.port).toBe(5170);
    expect(config.server?.host).toBe("127.0.0.1");
    expect(config.server?.proxy).toEqual({
      "/api/eap": { target: "http://127.0.0.1:8080", changeOrigin: true, ws: true },
    });
  });

  it("rejects a non-numeric VITE_PORT", async () => {
    write(".env", "VITE_PORT=abc");

    await expect(defineApplicationConfig(async () => ({ vite: { root } }))(serve)).rejects.toThrow(
      /VITE_PORT/,
    );
  });

  it("rejects a VITE_PROXY that is not a JSON object of string targets", async () => {
    write(".env", 'VITE_PROXY=["/api","http://x"]');

    await expect(defineApplicationConfig(async () => ({ vite: { root } }))(serve)).rejects.toThrow(
      /VITE_PROXY/,
    );
  });

  it("applies the user vite config last", async () => {
    write(".env", "VITE_BASE=/from-env/");
    const config = await defineApplicationConfig(async () => ({
      vite: { root, base: "/from-user/" },
    }))(build);

    expect(config.base).toBe("/from-user/");
  });
});

describe("defineApplicationConfig pages", () => {
  it("collects HTML entries into rolldown input keyed by path", async () => {
    write("index.html");
    write("login.html");
    write("domains/console/index.html");
    write("domains/reports/index.html");

    const config = await defineApplicationConfig(async () => ({
      application: { pages: ["index.html", "login.html", "domains/*/index.html"] },
      vite: { root },
    }))(build);

    expect(config.build?.rolldownOptions?.input).toEqual({
      index: join(root, "index.html"),
      login: join(root, "login.html"),
      "domains/console/index": join(root, "domains/console/index.html"),
      "domains/reports/index": join(root, "domains/reports/index.html"),
    });
  });

  it("fails when a page pattern matches nothing", async () => {
    write("index.html");

    await expect(
      defineApplicationConfig(async () => ({
        application: { pages: ["index.html", "domains/*/index.html"] },
        vite: { root },
      }))(build),
    ).rejects.toThrow(/domains\/\*\/index\.html/);
  });

  it("rejects page patterns that match non-HTML files", async () => {
    write("index.html");
    write("src/main.ts");

    await expect(
      defineApplicationConfig(async () => ({
        application: { pages: ["index.html", "src/*"] },
        vite: { root },
      }))(build),
    ).rejects.toThrow(/\.html/);
  });

  it("supports aliased page maps and attaches html alias plugin", async () => {
    write("index.html");
    write("src/login/index.html");

    const config = await defineApplicationConfig(async () => ({
      application: {
        pages: {
          index: "index.html",
          login: "src/login/index.html",
        },
      },
      vite: { root },
    }))(build);

    expect(config.build?.rolldownOptions?.input).toEqual({
      index: join(root, "index.html"),
      login: join(root, "src/login/index.html"),
    });
    expect(pluginNames(config)).toContain("eap:html-page-aliases");
  });

  it("leaves single-entry applications on Vite's default input", async () => {
    write("index.html");
    const config = await defineApplicationConfig(async () => ({ vite: { root } }))(build);

    expect(config.build?.rolldownOptions?.input).toBeUndefined();
  });
});

describe("definePortalConfig & defineModuleConfig", () => {
  it("configures a portal host with MPA pages", async () => {
    write("index.html");
    write("login.html");

    const config = await definePortalConfig(async () => ({
      application: { pages: ["index.html", "login.html"] },
      federation: { name: "eap_portal", shared: ["@eap/ui"] },
      vite: { root },
    }))(build);

    expect(config.build?.rolldownOptions?.input).toEqual({
      index: join(root, "index.html"),
      login: join(root, "login.html"),
    });
    expect(pluginNames(config)).toContain("vite:vue");
  });

  it("configures a remote module with CORS and requires placeholder index.html", async () => {
    await expect(
      defineModuleConfig(async () => ({
        federation: { name: "eap_console", exposes: { "./entry": "./src/entry.ts" } },
        vite: { root },
      }))(build),
    ).rejects.toThrow(/index\.html/);

    write("index.html");
    const config = await defineModuleConfig(async () => ({
      federation: { name: "eap_console", exposes: { "./entry": "./src/entry.ts" } },
      vite: { root },
    }))(build);

    expect(config.server?.cors).toBe(true);
    expect(config.preview?.cors).toBe(true);
    expect(pluginNames(config)).toContain("vite:vue");
  });

  it("rejects invalid MF names and malformed expose keys", async () => {
    write("index.html");

    await expect(
      definePortalConfig(async () => ({
        federation: { name: "eap-portal" },
        vite: { root },
      }))(build),
    ).rejects.toThrow(/valid JS identifier/);

    await expect(
      defineModuleConfig(async () => ({
        federation: { name: "eap_console", exposes: {} },
        vite: { root },
      }))(build),
    ).rejects.toThrow(/expose/);

    await expect(
      defineModuleConfig(async () => ({
        federation: { name: "eap_console", exposes: { entry: "./src/entry.ts" } },
        vite: { root },
      }))(build),
    ).rejects.toThrow(/start with "\.\/"/);
  });
});
