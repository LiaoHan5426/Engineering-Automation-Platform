/** Native-platform recovery with recorded model chunks and real, read-only filesystem tools. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "playwright";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import type {} from "@deepseek-ai/dsh-session-persistence";
import type {} from "@deepseek-ai/dsh-session-title";
import {
  acknowledgeReloadConnectionLoss,
  captureExpandedTurnProcessAria,
  fixtureUserPrompts,
  launchWebScaffold,
  watchConsole,
} from "./scaffold.ts";
import { connectFreshWorkspace, newEnglishPage } from "./support.ts";

const FIXTURE = fileURLToPath(
  new URL("../../../snapshots/web/code-language/session.v4.jsonl", import.meta.url),
);
const FILES = [
  {
    name: "sample.pyi",
    text: "from typing import Protocol\n\nclass Greeter(Protocol):\n    def greet(self, name: str) -> str: ...\n",
  },
  { name: "deploy.ps1", text: 'param([string]$Name = "World")\nWrite-Host "Hello, $Name"\n' },
  { name: "table.csv", text: "name,count\napples,12\npears,7\n" },
];

describe("portable recorded-session recovery", () => {
  it.each([
    { name: "Chromium", engine: chromium },
    { name: "WebKit", engine: webkit },
  ])(
    "$name preserves real file results across streaming reload and session reopening",
    async ({ engine }) => {
      // Compare this platform's complete durable log below, not the POSIX-only skill catalog.
      // Replay consumption remains enforced by scaffold.close(). The borrowed fixture is never written.
      const scaffold = await launchWebScaffold({
        replayFixture: FIXTURE,
        compareReplaySession: false,
      });
      onTestFinished(() => scaffold.close());
      const cwd = join(scaffold.workspaceCwd, "workspace");
      await mkdir(cwd, { recursive: true });
      await Promise.all(FILES.map((file) => writeFile(join(cwd, file.name), file.text)));
      const release = Promise.withResolvers<void>();
      const reached = Promise.withResolvers<string>();
      let paused = false;
      const off = scaffold.ctx.on(
        "llm/stream",
        async function* (_options, next) {
          for await (const chunk of next()) {
            yield chunk;
            if (!paused && chunk.type === "text-delta" && chunk.text.trim()) {
              paused = true;
              reached.resolve(chunk.text.trim());
              await release.promise;
            }
          }
        },
        { prepend: true },
      );
      onTestFinished(() => {
        release.resolve();
        off();
      });
      const browser = await engine.launch();
      onTestFinished(() => browser.close());
      const page = await newEnglishPage(browser);
      const console = watchConsole(page);
      await page.goto(scaffold.authenticatedUrl);
      await connectFreshWorkspace(page, scaffold.workspaceCwd);
      const prompt = fixtureUserPrompts(await readFile(FIXTURE, "utf8"))[0]!;
      const input = page.locator('[data-composer-input][contenteditable="true"]').first();
      const settled = scaffold.whenTurnSettled();
      await input.fill(prompt);
      await input.press("Enter");
      const partial = await reached.promise;
      try {
        const streaming = page
          .locator('[data-streaming="true"]')
          .getByText(partial, { exact: true });
        await streaming.waitFor({ timeout: 15_000 });
        const warningStart = console.warnings.length;
        await page.reload();
        await streaming.waitFor({ timeout: 15_000 });
        acknowledgeReloadConnectionLoss(console, warningStart);
      } finally {
        release.resolve();
      }
      const sessionId = await settled;
      await page.getByText("Read all three files.", { exact: true }).waitFor();
      const session = scaffold.ctx.agents.get(sessionId)?.session;
      if (session === undefined) throw new Error("Recovered turn has no live session");
      const events = session.snapshotEvents();
      const results = events.flatMap((event) => (event.type === "tool/result" ? [event.data] : []));
      expect(results).toHaveLength(3);
      expect(events.filter((event) => event.type === "tool/call")).toHaveLength(3);
      for (const file of FILES) {
        expect(results).toContainEqual(
          expect.objectContaining({
            meta: expect.objectContaining({ path: join(cwd, file.name) }),
            message: expect.objectContaining({ isError: false }),
          }),
        );
        expect(await readFile(join(cwd, file.name), "utf8")).toBe(file.text);
      }
      const before = JSON.stringify(events);
      const stored = await scaffold.ctx.sessionPersistence.open(sessionId, "read");
      try {
        expect(JSON.stringify((await stored.read()).events)).toBe(before);
      } finally {
        await stored.close();
      }
      const aria = await captureExpandedTurnProcessAria(
        page,
        '[class*="centerCol"]',
        scaffold.workspaceCwd,
      );
      expect(aria).toContain("Read sample.pyi");
      expect(aria).not.toContain("Failed Read");
      const warningStart = console.warnings.length;
      await page.reload();
      await page.getByText("Read all three files.", { exact: true }).waitFor();
      acknowledgeReloadConnectionLoss(console, warningStart);
      expect(
        await captureExpandedTurnProcessAria(page, '[class*="centerCol"]', scaffold.workspaceCwd),
      ).toBe(aria);
      await page.getByRole("button", { name: "New session", exact: true }).last().click();
      await page.getByText("Into the Unknown", { exact: true }).waitFor();
      const title = events.find((event) => event.type === "session/title");
      if (title?.type !== "session/title")
        throw new Error("Recovered session has no durable title");
      await page
        .getByRole("treeitem")
        .filter({ has: page.getByText(title.data.title, { exact: true }) })
        .click();
      await page.getByText("Read all three files.", { exact: true }).waitFor();
      expect(
        await captureExpandedTurnProcessAria(page, '[class*="centerCol"]', scaffold.workspaceCwd),
      ).toBe(aria);
      expect(JSON.stringify(session.snapshotEvents())).toBe(before);
      const reopened = await scaffold.ctx.sessionPersistence.open(sessionId, "read");
      try {
        expect(JSON.stringify((await reopened.read()).events)).toBe(before);
      } finally {
        await reopened.close();
      }
      expect(console.pageErrors).toEqual([]);
      expect(console.warnings).toEqual([]);
    },
  );
});
