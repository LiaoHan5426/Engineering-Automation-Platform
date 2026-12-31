import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "../src/paths.ts";
import { replayPolicy } from "./replay-policy.ts";

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: FRONTEND_ROOT, encoding: "utf8" });
const revision = process.env.EAP_ARCHIVE_REPLAY;
test.skipIf(!revision)(
  "Forge fixture migration rejects a retained three-argument restore call before writing",
  async () => {
    if (!revision || !/^[a-f0-9]{7,40}$/.test(revision))
      throw new Error("Expected frontend commit SHA");
    const from = git("rev-parse", `${revision}:deepseek-harness`).trim();
    const lock = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8"));
    const pkg = "experimental/client-ui-forge";
    const dir = `dsh-packages/${pkg}`;
    const fixture = "tests/client-fixtures.client.ts";
    const consumer = "tests/panel-entries.client.spec.tsx";
    const root = mkdtempSync(join(FRONTEND_ROOT, dir, ".forge-replay-"));
    const file = (path: string) => join(root, dir, path);
    const read = (path: string) => readFileSync(file(path), "utf8");
    try {
      for (const path of [
        fixture,
        consumer,
        "package.json",
        "src/types.ts",
        "src/client/locales.ts",
      ]) {
        mkdirSync(dirname(file(path)), { recursive: true });
        writeFileSync(file(path), git("show", `${revision}:frontend/${dir}/${path}`));
      }
      const policy = JSON.parse(replayPolicy(join(FRONTEND_ROOT, lock.migrationManifest), dir));
      // Exercise a proposed approval in isolation, not an unconditional historical migration.
      policy.testBatches = [{ from, to: lock.importedCommit, packages: [pkg], paths: [fixture] }];
      writeFileSync(join(root, lock.migrationManifest), JSON.stringify(policy));
      writeFileSync(join(root, "upstream-lock.json"), JSON.stringify(lock));
      vi.doMock("../src/paths.ts", () => ({
        FRONTEND_ROOT: root,
        HARNESS_DIR,
        UPSTREAM_LOCK: join(root, "upstream-lock.json"),
      }));
      const { runOverlays } = await import("../src/overlay.ts");
      const run = (mode: string) =>
        runOverlays(["--from", from, "--tag", lock.importedCommit, mode]);
      const old = read(fixture),
        original = read(consumer);
      for (const mode of ["--check", "--write"]) {
        expect(() => run(mode)).toThrow(
          /retained contract: .*panel-entries.*client-fixtures.*TS2554/,
        );
        expect(read(fixture)).toBe(old);
        expect(read(consumer)).toBe(original);
      }
      const fixed = original.replace("removed(true, false, {", "removed(true, {");
      expect(fixed).not.toBe(original);
      writeFileSync(file(consumer), fixed);
      expect(run("--check")).toBe(0);
      expect(read(fixture)).toBe(old);
      const target = execFileSync(
        "git",
        ["show", `${lock.importedCommit}:packages/${pkg}/${fixture}`],
        { cwd: HARNESS_DIR, encoding: "utf8" },
      );
      expect(target).not.toBe(old);
      for (let i = 0; i < 2; i++) {
        expect(run("--write")).toBe(0);
        expect(read(fixture)).toBe(target);
        expect(read(consumer)).toBe(fixed);
      }
    } finally {
      vi.doUnmock("../src/paths.ts");
      rmSync(root, { recursive: true, force: true });
    }
  },
  120000,
);
