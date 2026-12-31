import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  loadApplicationPlugins,
  loadConditionPlugins,
  viteAppLoadingPlugin,
  viteArchiverPlugin,
  viteInjectMetadataPlugin,
} from "../src/index.ts";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "eap-vite-plugins-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("vite-config plugins", () => {
  it("loads only plugins whose condition is true", () => {
    const plugins = loadConditionPlugins([
      { condition: true, plugins: () => [{ name: "enabled-plugin" }] },
      { condition: false, plugins: () => [{ name: "disabled-plugin" }] },
    ]);
    expect(plugins.map((p) => (p as { name: string }).name)).toEqual(["enabled-plugin"]);
  });

  it("injects build metadata from package.json into HTML head", () => {
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "package.json"), JSON.stringify({ version: "1.2.3" }));
    const plugin = viteInjectMetadataPlugin({ root, buildTime: "2026-12-23T00:00:00Z" });
    const hook = plugin.transformIndexHtml as (html: string) => {
      html: string;
      tags: Array<{ tag: string; attrs: Record<string, string> }>;
    };
    const result = hook("<html><head></head><body></body></html>");
    expect(result.tags[0]?.tag).toBe("meta");
    expect(result.tags[0]?.attrs.content).toContain("1.2.3");
    expect(result.tags[0]?.attrs.content).toContain("2026-12-23T00:00:00Z");
  });

  it("injects app loading markup and respects exclude patterns", () => {
    const plugin = viteAppLoadingPlugin({ title: "EAP Loading", exclude: ["login"] });
    const hook = plugin.transformIndexHtml as (
      html: string,
      ctx: { filename: string; path: string },
    ) => string | { html: string };

    const mainResult = hook('<body><div id="app"></div></body>', {
      filename: "index.html",
      path: "/index.html",
    });
    const mainHtml = typeof mainResult === "string" ? mainResult : mainResult.html;
    expect(mainHtml).toContain("EAP Loading");
    expect(mainHtml).toContain("eap-boot-loading");

    const loginHtml = hook('<body><div id="app"></div></body>', {
      filename: "src/login/index.html",
      path: "/src/login/index.html",
    });
    expect(loginHtml).toBe('<body><div id="app"></div></body>');
  });

  it("assembles enabled application plugins", () => {
    const plugins = loadApplicationPlugins({
      aliases: [{ outputHtml: "login.html", sourceHtml: "src/login/index.html" }],
      appLoading: { title: "Portal" },
      archiver: true,
      injectMetadata: { version: "0.1.0", buildTime: "2026-12-23" },
    });
    const names = plugins.map((p) => (p as { name: string }).name);
    expect(names).toEqual([
      "eap:html-page-aliases",
      "eap:app-loading",
      "eap:inject-metadata",
      "eap:print-info",
      "eap:archiver",
    ]);
  });

  it("archives build output directory into a zip file", () => {
    const outDir = join(root, "dist");
    mkdirSync(join(outDir, "assets"), { recursive: true });
    writeFileSync(join(outDir, "index.html"), "<html>ok</html>");
    writeFileSync(join(outDir, "assets/app.js"), "console.log(1)");

    const plugin = viteArchiverPlugin({ name: "portal-bundle" });
    (plugin.configResolved as (cfg: { root: string; build: { outDir: string } }) => void)({
      root,
      build: { outDir: "dist" },
    });
    (plugin.closeBundle as () => void)();

    const zipPath = join(root, "portal-bundle.zip");
    expect(existsSync(zipPath)).toBe(true);
    const unzipped = unzipSync(new Uint8Array(readFileSync(zipPath)));
    expect(Object.keys(unzipped).toSorted()).toEqual(["assets/app.js", "index.html"]);
  });
});
