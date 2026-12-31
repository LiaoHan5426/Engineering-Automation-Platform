import { chromium } from "playwright";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { stripVTControlCharacters } from "node:util";
import { createInterface } from "node:readline";

const server = createServer().listen(0, "127.0.0.1");
await once(server, "listening");
const port = server.address().port;
await new Promise((resolve) => server.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const home = await mkdtemp(join(tmpdir(), "vue-product-"));
const windows = process.platform === "win32";
const dev = spawn("vp", ["run", "dev", "--port", String(port), "--strictPort"], {
  cwd: new URL("../../../../", import.meta.url),
  detached: !windows,
  env: { ...process.env, DSH_HOME: home, DSH_WEB_DEV_HOST: "", DSH_WEB_DEV_TOKEN: "" },
  stdio: ["ignore", "pipe", "ignore"],
});
let launchUrl;
createInterface({ input: dev.stdout }).on("line", (line) => {
  const url = stripVTControlCharacters(line).match(/https?:\/\/[^\s]+/u)?.[0];
  if (url?.startsWith(`${origin}/?token=`)) launchUrl = url;
});
let browser;
try {
  const deadline = Date.now() + 90000;
  while (true) {
    if (dev.exitCode !== null || Date.now() > deadline)
      throw new Error(`dev unavailable: exit ${dev.exitCode}`);
    const response = await fetch(origin, { signal: AbortSignal.timeout(2000) }).catch(
      () => undefined,
    );
    if (response) {
      await response.body?.cancel();
      if (response.status === 200 || (response.status === 401 && launchUrl)) break;
      assert.equal(response.status, 401);
    }
    await delay(300);
  }
  const profile = JSON.parse(await readFile(join(home, "profiles/web/package.json"), "utf8"));
  const bundles = profile.dsh.profile.bundles;
  const expectedBundles = [
    "@deepseek-ai/dsh-base",
    "@deepseek-ai/dsh-web-app",
    "@deepseek-ai/dsh-bundle-web-app-vue",
  ];
  assert.deepEqual(
    bundles.filter((name) => expectedBundles.includes(name)),
    expectedBundles,
    "Vue must extend the official Web bundle once, in order",
  );
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  const zh = process.env.SMOKE_PREVIEW === "zh";
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    locale: zh ? "zh-CN" : "en-US",
  });
  const errors = [];
  const viewerSmoke = process.env.SMOKE_VIEWER === "1";
  const pdfSmoke = process.env.SMOKE_PDF === "1";
  const dockSmoke = process.env.SMOKE_DOCK === "1";
  if (viewerSmoke || pdfSmoke || dockSmoke)
    await page.addInitScript((dock) => {
      // Capture Vue components while retaining the real loader, async imports and Host routes.
      Object.defineProperty(window, "__ModuleLoader__", {
        configurable: true,
        set(loader) {
          Object.defineProperty(window, "__ModuleLoader__", {
            value: loader,
            writable: true,
            configurable: true,
          });
          let load = loader.load;
          Object.defineProperty(loader, "load", {
            configurable: true,
            get: () => load,
            set(next) {
              load = function (row) {
                if (
                  ![
                    ...(dock ? ["@deepseek-ai/dsh-client-ui-dockkit"] : []),
                    "@deepseek-ai/dsh-client-ui-code-viewer-vue",
                    "@deepseek-ai/dsh-client-ui-sidebar-documentpreview-vue",
                  ].includes(row.id)
                )
                  return next.call(this, row);
                return next.call(this, {
                  ...row,
                  factory(require) {
                    return row.factory(
                      new Proxy(require, {
                        apply(target, self, args) {
                          const vue = Reflect.apply(target, self, args);
                          if (args[0] !== "vue") return vue;
                          return {
                            ...vue,
                            defineComponent(...params) {
                              const component = vue.defineComponent(...params);
                              if (dock && params[0]?.name === "DockSurfaceInternal")
                                window.dockFixture = { vue, component };
                              if (params[1]?.name === "ZoomViewport") window.pdfZoom = component;
                              if (params[1]?.name === "LazyPdfBody")
                                window.mountPdf = (bytes) => {
                                  const node = document.createElement("div");
                                  node.id = "pdf-smoke";
                                  node.style.cssText =
                                    "position:fixed;inset:10px auto auto 10px;width:480px;height:360px;display:flex;flex-direction:column;z-index:9999";
                                  document.body.append(node);
                                  const tab = (window.pdfTab ??= {
                                    id: "pdf-test",
                                    signal: new AbortController().signal,
                                  });
                                  const view = (window.pdfView ??= vue.ref({
                                    position: { page: 1 },
                                  }));
                                  const app = vue.createApp(component, {
                                    ZoomViewport: window.pdfZoom,
                                    content: { kind: "bytes", data: new Uint8Array(bytes) },
                                    t: (key, args) => args?.message ?? key,
                                    useTabInfo: () => vue.shallowRef({ tab }),
                                    useStore: () => view,
                                    retainTab: () => {},
                                    actions: {
                                      clearFailedPages() {},
                                      failPage(_, page) {
                                        node.dataset.failed = String(page);
                                      },
                                      position(_, pos) {
                                        view.value.position = pos;
                                      },
                                      zoom(_, zoom) {
                                        view.value.zoom = zoom;
                                      },
                                    },
                                  });
                                  app.mount(node);
                                  window.releasePdf = () => {
                                    app.unmount();
                                    node.remove();
                                  };
                                };
                              if (params[1]?.name === "LazyCodeViewer")
                                window.mountViewer = () => {
                                  const node = document.createElement("div");
                                  node.id = "viewer-smoke";
                                  document.body.append(node);
                                  const app = vue.createApp(component, {
                                    code: "const answer = 42",
                                    path: "fixture.js",
                                    t: (key) => key,
                                    useFindShortcut: () => vue.ref(null),
                                    useColorScheme: () => vue.ref(false),
                                    registerEditor: () => () => {
                                      node.dataset.released = "yes";
                                    },
                                    onLoadFailure: () => {
                                      node.dataset.failed = "yes";
                                    },
                                  });
                                  app.mount(node);
                                  window.releaseViewer = () => app.unmount();
                                };
                              return component;
                            },
                          };
                        },
                      }),
                    );
                  },
                });
              };
            },
          });
        },
      });
    }, dockSmoke);
  const issues = new Set();
  let corruptFixture = false;
  const pageDiagnostics = new Set([
    "Unable to get page 2 to initialize viewer UnknownErrorException",
    "Unable to get page for page view UnknownErrorException",
    "renderView: Error: pdfPage is not loaded",
  ]);
  let expectedDiagnostics = 0;
  page.on("console", (msg) => {
    // PDF.js reports the intentionally missing object in this fixture to the console.
    if (corruptFixture) {
      const url = msg.location().url;
      if (
        (msg.type() === "warning" &&
          url.startsWith("blob:") &&
          msg.text() === "Warning: checkLastPage - invalid /Pages tree /Count: 2.") ||
        (msg.type() === "error" &&
          /\/client\.pdf\.js(?:\?|$)/.test(url) &&
          pageDiagnostics.has(msg.text().split("\n")[0]))
      ) {
        expectedDiagnostics++;
        return;
      }
    }
    if (["error", "warning"].includes(msg.type())) issues.add(msg.type());
  });
  page.on("pageerror", (error) => errors.push(error.name));
  // Warm Vite's on-demand ESM module graph so cold transform saturation does not
  // starve the /api/remote.mux WebSocket proxy past connection's 3000ms readiness warn.
  const muxReady = page
    .waitForEvent("websocket", (ws) => new URL(ws.url()).pathname === "/api/remote.mux")
    .then((ws) => new Promise((resolve) => ws.once("framereceived", resolve)))
    .catch(() => {});
  await page.goto(launchUrl ?? origin, { waitUntil: "networkidle" }).catch(() => {
    throw new Error("Host navigation failed");
  });
  await Promise.race([muxReady, delay(15000)]);
  issues.clear();
  errors.length = 0;
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {
    throw new Error("Host reload failed");
  });
  assert.ok(await page.evaluate(() => Boolean(window.__DSH_BOOT__)), "Host injection missing");
  // An inject reference alone is not a provider. Inspect actual wire rows only.
  const rows = await page.evaluate(() => window.__DSH_BOOT__.entries.map(({ id }) => id));
  for (const id of ["ui-renderer-vue", "commands", "input-trigger", "ui-code-viewer-vue"]) {
    const name = `@deepseek-ai/dsh-client-${id}`;
    assert.equal(rows.filter((row) => row === name).length, 1, `Expected one boot row: ${name}`);
  }
  for (const id of ["ui-renderer", "ui-react", "ui-code-viewer"]) {
    assert.ok(!rows.includes(`@deepseek-ai/dsh-client-${id}`), `Unexpected original UI row: ${id}`);
  }
  try {
    await page
      .locator('[contenteditable="true"],textarea')
      .first()
      .or(page.getByText("Failed to load plugins", { exact: true }))
      .first()
      .waitFor({ timeout: 30000 });
    assert.ok(await page.locator('[contenteditable="true"],textarea').first().isVisible());
    assert.ok(await page.locator("[data-slot]").count(), "No Vue slots");
    await page
      .locator('[data-slot="sidebar"]')
      .getByRole("tree")
      .first()
      .waitFor({ timeout: 10000 });
    const editor = page.locator('[contenteditable="true"]:visible,textarea:visible').first();
    await page
      .getByText(zh ? "预览版说明" : "Preview Notice", { exact: true })
      .waitFor({ timeout: 8000 });
    await page
      .getByRole("button", { name: zh ? "继续" : "Continue", exact: true })
      .click({ timeout: 5000 });
    await page
      .getByText(zh ? "开始使用" : "Get started", { exact: true })
      .waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
    await editor.click({ timeout: 5000 });
    await editor.press("/");
    const menu = page.locator("[data-trigger-menu]");
    await menu.getByRole("option").nth(1).waitFor({ timeout: 10000 });
    const active = async () => {
      const selected = menu.getByRole("option", { selected: true });
      await selected.waitFor({ timeout: 3000 });
      const id = await selected.getAttribute("id");
      assert.ok(id);
      assert.equal(await menu.getByRole("listbox").getAttribute("aria-activedescendant"), id);
      return id;
    };
    const first = await active();
    await editor.press("ArrowDown");
    assert.notEqual(await active(), first);
    await editor.press("ArrowUp");
    assert.equal(await active(), first);
    await editor.press("Escape");
    await menu.waitFor({ state: "hidden", timeout: 3000 });
    const draft = () =>
      editor.evaluate((node) =>
        node instanceof HTMLTextAreaElement ? node.value : node.textContent,
      );
    assert.equal(await draft(), "/", "Escape must preserve the slash draft");
    await editor.press("Backspace");
    assert.equal(await draft(), "", "Backspace must clear the draft");
    if (process.env.SMOKE_SCROLLBAR === "1") {
      const list = page.locator('[data-slot="sidebar"] [data-sidebar-list-area]:visible');
      await list.waitFor({ timeout: 5000 });
      const state = () =>
        list.evaluate((node) => {
          const css = getComputedStyle(node);
          return {
            quiet: node.hasAttribute("data-sidebar-scrollbar-quiet"),
            width: node.clientWidth,
            gutter: css.scrollbarGutter,
            delay: css.transitionDelay,
            duration: css.transitionDuration,
            thumb: css.getPropertyValue("--dsh-scrollbar-thumb").trim(),
          };
        });
      await list.hover({ timeout: 5000 });
      const visible = await state();
      assert.equal(visible.quiet, false);
      assert.equal(visible.gutter, "stable");
      assert.ok(visible.width > 0);
      await editor.hover({ timeout: 5000 });
      const away = await state();
      assert.equal(away.quiet, true);
      assert.equal(away.width, visible.width);
      assert.equal(away.delay, "0.5s, 0.5s");
      assert.equal(away.duration, "0.2s, 0.2s");
      const transitions = await list.evaluate(async (node) => {
        const thumbs = node
          .getAnimations()
          .filter(
            (animation) =>
              animation instanceof CSSTransition &&
              animation.transitionProperty.startsWith("--dsh-scrollbar-thumb"),
          );
        await Promise.all(thumbs.map((animation) => animation.finished));
        return thumbs.map((animation) => animation.transitionProperty).sort();
      });
      assert.deepEqual(transitions, ["--dsh-scrollbar-thumb", "--dsh-scrollbar-thumb-hover"]);
      const faded = await state();
      assert.notEqual(faded.thumb, visible.thumb);
      assert.equal(faded.width, visible.width);
      assert.match(faded.thumb, /^(transparent|rgba\(0, 0, 0, 0\))$/);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const reduced = await state();
      assert.equal(reduced.duration, "0s");
      assert.equal(reduced.delay, away.delay);
      await list.hover({ timeout: 5000 });
      assert.equal((await state()).thumb, visible.thumb);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      console.log("scrollbar:", {
        width: visible.width,
        delay: away.delay,
        fade: away.duration,
        reduced: reduced.duration,
      });
    }
    const headline = page.locator('[data-slot="conversation.hero.headline"]');
    assert.equal(await headline.count(), 1, "Expected a single hero headline slot");
    assert.ok((await headline.textContent())?.trim(), "Missing signed-out headline fallback");
    if (dockSmoke) {
      await page.waitForFunction(() => !!window.dockFixture, null, { timeout: 10000 });
      await page.evaluate(() => {
        const { vue, component } = window.dockFixture;
        const root = document.createElement("div");
        root.style.cssText =
          "position:fixed;left:20px;top:20px;width:300px;height:200px;z-index:60";
        const guest = document.createElement("iframe");
        guest.id = "dock-guest";
        guest.style.cssText =
          "position:fixed;left:500px;top:100px;width:400px;height:300px;z-index:60";
        guest.srcdoc =
          '<button style="position:fixed;inset:0" onclick="this.textContent=1">0</button>';
        document.body.append(root, guest);
        const log = (window.dockEvents = []);
        const noop = () => {};
        const app = vue.createApp(component, {
          state: { rootId: "pane", nodes: { pane: { id: "pane", kind: "pane", tabs: ["tab"] } } },
          canSplit: false,
          labels: {},
          renderTab: noop,
          intents: {
            focusTab: noop,
            focusPane: noop,
            splitPane: noop,
            addTab: noop,
            closeTab: noop,
            dropOutside: (...args) => {
              log.push(args);
              return log.length === 1;
            },
            floatTab: (id) => log.push(["float", id]),
          },
          draw: (callbacks) =>
            vue.h(
              "button",
              {
                id: "dock-drag",
                onPointerdown: (event) => {
                  callbacks.onTabPressed("tab", event);
                  // Force capture loss so only the shield keeps pointerup in the parent.
                  event.currentTarget.releasePointerCapture(event.pointerId);
                },
              },
              "Drag",
            ),
        });
        app.mount(root);
        window.releaseDock = () => {
          app.unmount();
          root.remove();
        };
      });
      const guestButton = page.frameLocator("#dock-guest").locator("button");
      await guestButton.waitFor({ timeout: 5000 });
      const guestHit = () =>
        page.evaluate(() => document.elementFromPoint(650, 220)?.id === "dock-guest");
      assert.equal(await guestHit(), true);
      const drag = async () => {
        await page.locator("#dock-drag").hover({ timeout: 5000 });
        await page.mouse.down();
        await page.mouse.move(650, 220, { steps: 10 });
        assert.equal(await guestHit(), false, "iframe must be shielded during drag");
      };
      await drag();
      await page.mouse.up();
      assert.deepEqual(await page.evaluate(() => window.dockEvents), [["tab", 650, 220]]);
      assert.equal(await guestHit(), true);
      await drag();
      await page.mouse.up();
      const expected = [
        ["tab", 650, 220],
        ["tab", 650, 220],
        ["float", "tab"],
      ];
      assert.deepEqual(await page.evaluate(() => window.dockEvents), expected);
      await drag();
      await page.evaluate(() => window.releaseDock());
      assert.equal(await guestHit(), true, "unmount must remove the shield");
      await page.mouse.up();
      assert.deepEqual(await page.evaluate(() => window.dockEvents), expected);
      await page.mouse.click(650, 220);
      assert.equal(await guestButton.textContent(), "1");
      await page.locator("#dock-guest").evaluate((node) => node.remove());
      console.log(
        "dock-smoke: iframe shield, accept, float fallback, unmount and restored input passed",
      );
    }
    if (pdfSmoke) {
      const { pdfFixture, corruptedSecondPagePdfFixture } =
        await import("../../../../dsh-packages/client/ui-sidebar-documentpreview/tests/pdf-fixture.ts");
      assert.ok(
        await page.evaluate(() => !!window.mountPdf && !!window.pdfZoom),
        "Missing PDF components",
      );
      const mountPdf = () =>
        page.evaluate((bytes) => window.mountPdf(bytes), Array.from(pdfFixture(4)));
      await mountPdf();
      const pdf = page.locator("#pdf-smoke");
      await page.waitForFunction(
        () =>
          document.querySelector(
            "#pdf-smoke .textLayer span, #pdf-smoke [role=alert], #pdf-smoke[data-failed]",
          ),
        null,
        { timeout: 15000 },
      );
      assert.match(await pdf.textContent(), /Selectable PDF text/);
      assert.ok(
        await pdf
          .locator("canvas")
          .first()
          .evaluate((c) => c.width > 0 && c.height > 0),
      );
      const box = await pdf
        .locator(".textLayer span")
        .filter({ hasText: "Selectable PDF text" })
        .first()
        .boundingBox();
      assert.ok(box);
      await page.mouse.move(box.x + 1, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, { steps: 12 });
      await page.mouse.up();
      assert.match(await page.evaluate(() => getSelection().toString()), /Selectable PDF text/);
      const port = pdf.locator("[data-document-zoom-scrollport]");
      const width = await pdf
        .locator(".page")
        .first()
        .evaluate((el) => el.offsetWidth);
      await port.dispatchEvent("wheel", {
        ctrlKey: true,
        deltaY: -240,
        clientX: 170,
        clientY: 140,
        cancelable: true,
      });
      await page.waitForFunction(
        (w) =>
          window.pdfView.value.zoom?.scale &&
          document.querySelector("#pdf-smoke .page").offsetWidth > w,
        width,
        { timeout: 5000 },
      );
      const enlarged = await pdf
        .locator(".page")
        .first()
        .evaluate((el) => el.offsetWidth);
      await port.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await page.waitForFunction(() => window.pdfView.value.position.page === 2, null, {
        timeout: 5000,
      });
      await page.evaluate(() => window.releasePdf());
      await mountPdf();
      await page.waitForFunction(
        (w) => {
          const port = document.querySelector("#pdf-smoke [data-document-zoom-scrollport]");
          const second = port?.querySelector('.page[data-page-number="2"]');
          return (
            second?.offsetWidth === w &&
            second.getBoundingClientRect().top <= port.getBoundingClientRect().top + 1 &&
            second.getBoundingClientRect().bottom > port.getBoundingClientRect().top
          );
        },
        enlarged,
        { timeout: 10000 },
      );
      await page.evaluate(() => {
        window.releasePdf();
        delete window.pdfTab;
        delete window.pdfView;
      });
      console.log(
        "pdf-smoke: canvas, selection, zoom and second-page restore passed",
        width,
        enlarged,
      );
      corruptFixture = true;
      await page.evaluate(
        (bytes) => window.mountPdf(bytes),
        Array.from(corruptedSecondPagePdfFixture()),
      );
      await pdf.locator("[data-pdf-page-failed]").waitFor({ state: "attached", timeout: 10000 });
      assert.equal(await pdf.getAttribute("data-failed"), "2");
      await pdf
        .getByText("Healthy first page")
        .first()
        .waitFor({ state: "visible", timeout: 10000 });
      assert.equal(await pdf.locator('.page[data-page-number="1"] canvas').count(), 1);
      await page.evaluate(() => {
        window.releasePdf();
        delete window.pdfTab;
        delete window.pdfView;
      });
      corruptFixture = false;
      console.log(
        "pdf-smoke: broken second page isolated; expected diagnostics:",
        expectedDiagnostics,
      );
    }
    if (viewerSmoke) {
      const resources = () =>
        page.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .map((r) => r.name.match(/ui-code-viewer-vue\/(client\.[\w.-]+\.js)/)?.[1])
            .filter(Boolean),
        );
      assert.deepEqual(await resources(), []);
      assert.ok(
        await page.evaluate(() => typeof window.mountViewer === "function"),
        "Missing viewer factory",
      );
      await page.evaluate(() => window.mountViewer());
      const root = page.locator("#viewer-smoke");
      await page.waitForFunction(
        () => document.querySelector("#viewer-smoke .cm-line span, #viewer-smoke[data-failed]"),
        null,
        { timeout: 12000 },
      );
      assert.equal(await root.getAttribute("data-failed"), null);
      assert.equal(await root.locator(".cm-content").getAttribute("contenteditable"), "false");
      assert.equal(await root.locator(".cm-line").first().textContent(), "const answer = 42");
      const chunks = await resources();
      for (const name of [
        "client.code-viewer.js",
        "client.lang-javascript.js",
        "client.rolldown-runtime.js",
      ])
        assert.equal(chunks.filter((f) => f === name).length, 1, name);
      await page.evaluate(() => window.releaseViewer());
      assert.equal(await root.getAttribute("data-released"), "yes");
      assert.equal(await root.locator(".cm-editor").count(), 0);
      await page.evaluate(() => {
        document.querySelector("#viewer-smoke").remove();
        window.mountViewer();
      });
      await root.locator(".cm-line span").first().waitFor({ state: "attached", timeout: 10000 });
      assert.deepEqual(await resources(), chunks);
      await page.evaluate(() => {
        window.releaseViewer();
        document.querySelector("#viewer-smoke").remove();
        delete window.releaseViewer;
        delete window.mountViewer;
      });
      console.log("viewer-chunks:", chunks.join(","));
    }
    if (process.env.SMOKE_SLOTS === "1") {
      const inventory = await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        // Slot wrappers use display: contents. Compare names and multiplicity, not empty boxes.
        return Array.from(document.querySelectorAll("[data-slot]"), (node) =>
          node.getAttribute("data-slot"),
        ).sort();
      });
      console.log(`slot-names:${JSON.stringify(inventory)}`);
    }
    if (process.env.SMOKE_PREVIEW === "1" || zh) {
      page.setDefaultTimeout(10000);
      await page.getByRole("button", { name: zh ? "插件" : "Plugins", exact: true }).click();
      const panel = page.locator("[data-plugin-panel]");
      const name = "@deepseek-ai/dsh-read-aloud-bundle";
      await panel.getByRole("searchbox").fill(name, { timeout: 45000 });
      const responses = [];
      page.on("response", (response) => {
        const url = new URL(response.url());
        if (
          url.origin === origin &&
          url.pathname === "/api/plugin-manager/detail-file" &&
          url.searchParams.get("bundle") === name &&
          url.searchParams.get("document") === "docs/DETAIL.md" &&
          /^preview(?:\.zh)?\.svg$/.test(url.searchParams.get("path") ?? "")
        ) {
          responses.push({
            file: url.searchParams.get("path"),
            status: response.status(),
            type: response.headers()["content-type"]?.split(";")[0],
          });
        }
      });
      await panel.locator(`[data-plugin-package="${name}"]`).getByRole("button").first().click();
      const stage = panel.locator(`[data-plugin-detail="${name}"] [data-plugin-preview] > div`);
      const image = stage.locator("img");
      await image.waitFor({ state: "visible" });
      const facts = await image.evaluate(async (img) => {
        await img.decode();
        const bounds = img.parentElement.getBoundingClientRect();
        return {
          width: img.naturalWidth,
          height: img.naturalHeight,
          ratio: bounds.width / bounds.height,
        };
      });
      assert.deepEqual(responses, [
        { file: zh ? "preview.zh.svg" : "preview.svg", status: 200, type: "image/svg+xml" },
      ]);
      console.log("plugin-preview:", facts, JSON.stringify(responses));
      assert.ok(facts.width > 0 && facts.height > 0);
      assert.ok(Math.abs(facts.ratio - 16 / 9) < 0.01);
      assert.equal(await stage.getAttribute("aria-busy"), "false");
      assert.equal(await stage.locator("[data-plugin-preview-skeleton]").count(), 0);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction((selector) => {
        const rect = document.querySelector(selector)?.getBoundingClientRect();
        return rect && rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth;
      }, `[data-plugin-detail="${name}"] [data-plugin-preview] > div`);
      const narrow = await image.evaluate(async (img) => {
        await img.decode();
        const { width, height } = img.parentElement.getBoundingClientRect();
        return { width, height };
      });
      console.log("preview-narrow:", zh ? "zh" : "en", narrow);
      assert.ok(Math.abs(narrow.width / narrow.height - 16 / 9) < 0.01);
    }
    assert.deepEqual(
      await page
        .locator("[data-slot-error],[data-factory-error]")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.slotError ?? n.dataset.factoryError)),
      [],
    );
    assert.deepEqual(errors, []);
    assert.equal(issues.size, 0);
  } finally {
    console.log({
      errors,
      slots: await page.locator("[data-slot]").count(),
      buttons: await page.getByRole("button").count(),
      issues: [...issues].slice(0, 8),
    });
    if (process.env.SMOKE_SCREENSHOT)
      await page.screenshot({
        path: process.env.SMOKE_SCREENSHOT,
        animations: "disabled",
        caret: "hide",
      });
  }
} finally {
  await browser?.close();
  if (dev.pid && dev.exitCode === null) {
    if (windows) spawnSync("taskkill", ["/pid", String(dev.pid), "/t", "/f"], { stdio: "ignore" });
    else process.kill(-dev.pid, "SIGTERM");
    if (dev.exitCode === null) await once(dev, "exit");
  }
  await rm(home, { recursive: true, force: true, maxRetries: 5 });
}
