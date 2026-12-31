import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { runReplaySuites } from "./replay-suites.mjs";
import { expect, test, vi } from "vite-plus/test";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "../src/paths.ts";
import { replayPolicy } from "./replay-policy.ts";
const revision = process.env.EAP_ARCHIVE_REPLAY;
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: FRONTEND_ROOT, encoding: "utf8" });
test.skipIf(!revision)(
  "sidebar controller migrates with navigation, views and test harness",
  async () => {
    if (!revision || !/^[a-f0-9]{7,40}$/.test(revision))
      throw new Error("Expected historical revision");
    const dir = "dsh-packages/client/ui-sidebar-right";
    const root = mkdtempSync(join(FRONTEND_ROOT, dir, "tests/sidebar-replay-"));
    const lock = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8"));
    const file = (p: string) => join(root, dir, p);
    try {
      const files = git(
        "ls-tree",
        "--full-tree",
        "-r",
        "--name-only",
        `${revision}:frontend/${dir}`,
      )
        .trim()
        .split("\n")
        .filter(
          (f) =>
            f === "package.json" ||
            f === "locale/ru.json" ||
            f.startsWith("src/") ||
            /^tests\/(controller-harness|session-views|open-destination|persistence|stores)\.client\.(spec\.)?ts$/.test(
              f,
            ),
        );
      for (const f of files) {
        mkdirSync(dirname(file(f)), { recursive: true });
        writeFileSync(file(f), git("show", `${revision}:frontend/${dir}/${f}`));
      }
      for (const path of [
        "internal/tsconfig/base.json",
        "dsh-packages/test-support/client-runtime/src/index.ts",
      ]) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), git("show", `${revision}:frontend/${path}`));
      }
      expect(files.filter((f) => f.endsWith(".spec.ts"))).toHaveLength(4);
      writeFileSync(join(root, "upstream-lock.json"), JSON.stringify(lock));
      writeFileSync(
        join(root, lock.migrationManifest),
        replayPolicy(join(FRONTEND_ROOT, lock.migrationManifest), dir),
      );
      vi.doMock("../src/paths.ts", () => ({
        FRONTEND_ROOT: root,
        HARNESS_DIR,
        UPSTREAM_LOCK: join(root, "upstream-lock.json"),
      }));
      const { runOverlays } = await import("../src/overlay.ts");
      const args = [
        "--from",
        git("rev-parse", `${revision}:deepseek-harness`).trim(),
        "--tag",
        lock.importedCommit,
        "--write",
      ];
      const metadata = file("locale/ru.json");
      const original = readFileSync(metadata, "utf8");
      const target = git(
        "-C",
        HARNESS_DIR,
        "show",
        `${lock.importedCommit}:packages/client/ui-sidebar-right/locale/ru.json`,
      );
      expect(original).not.toBe(target);
      const customized = original.replace(/"title": "[^"]+"/, '"title": "Local sidebar"');
      expect(customized).not.toBe(original);
      writeFileSync(metadata, customized);
      runOverlays(args);
      expect(readFileSync(metadata, "utf8")).toBe(customized);
      writeFileSync(metadata, original);
      for (let pass = 0; pass < 2; pass++) {
        runOverlays(args);
        expect(readFileSync(metadata, "utf8")).toBe(target);
      }
      for (const path of files.filter(
        (f) =>
          f.startsWith("tests/") ||
          /^src\/client\/(stores|service|session-views?|tab-domain)\.ts$/.test(f),
      ))
        expect(readFileSync(file(path), "utf8")).toBe(
          readFileSync(join(FRONTEND_ROOT, dir, path), "utf8").replaceAll("\r\n", "\n"),
        );
      runReplaySuites(
        FRONTEND_ROOT,
        files
          .filter((f) => f.endsWith(".spec.ts"))
          .map((f) => relative(FRONTEND_ROOT, file(f)).replaceAll("\\", "/")),
        join(root, "results.json"),
      );
    } finally {
      vi.doUnmock("../src/paths.ts");
      rmSync(root, { recursive: true, force: true });
    }
  },
  90000,
);
