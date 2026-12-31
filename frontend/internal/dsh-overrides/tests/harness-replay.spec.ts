import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { HARNESS_DIR, UPSTREAM_LOCK } from "../src/paths.ts";

// Exercise the same empty clone and ignored output paths as the historical trial, without installing dependencies.
test.skipIf(!process.env.EAP_ARCHIVE_REPLAY)(
  "real upstream trial accepts ignored outputs but protects staged and untracked source changes",
  async () => {
    const target = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8")).importedCommit;
    expect(target).toMatch(/^[a-f0-9]{40}$/);
    const root = mkdtempSync(join(tmpdir(), "harness-state-"));
    const dir = join(root, "deepseek-harness");
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
    try {
      execFileSync("git", ["clone", "--shared", "--no-checkout", "-q", HARNESS_DIR, dir]);
      vi.doMock("../src/paths.ts", () => ({ HARNESS_DIR: dir }));
      const { assertCleanHarness } = await import("../src/harness-state.ts");
      const check = () => assertCleanHarness("trial", target);
      expect(() => assertCleanHarness("trial")).toThrow("uncommitted changes");
      git("checkout", "--detach", "-q", target);
      for (const file of ["packages/client/store/lib/typert.host.js", "dist/npm/example.tgz"]) {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        writeFileSync(join(dir, file), "fixture", { flag: "wx" });
      }
      expect(check).not.toThrow();
      expect(() => assertCleanHarness("trial", git("rev-parse", "HEAD^"))).toThrow("HEAD changed");
      git("config", "--local", "status.showUntrackedFiles", "no");
      const local = "packages/client/store/src/local-trial.ts";
      writeFileSync(join(dir, local), "export {};\n", { flag: "wx" });
      expect(check).toThrow("uncommitted changes");
      git("add", "--", local);
      expect(check).toThrow("uncommitted changes");
      expect(readFileSync(join(dir, local), "utf8")).toBe("export {};\n");
    } finally {
      vi.doUnmock("../src/paths.ts");
      rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    }
  },
  120000,
);
