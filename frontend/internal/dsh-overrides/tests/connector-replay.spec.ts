import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "../src/paths.ts";
import { replayPolicy } from "./replay-policy.ts";

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: FRONTEND_ROOT, encoding: "utf8" });

const revision = process.env.EAP_ARCHIVE_REPLAY;
test.skipIf(!revision)(
  "production batches update historical connector sources and add only applicable new tests",
  async () => {
    if (!revision || !/^[a-f0-9]{7,40}$/.test(revision))
      throw new Error("Expected frontend commit SHA");
    const from = git("rev-parse", `${revision}:deepseek-harness`).trim();
    const lock = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8"));
    // Resolve the same test runner as the workspace, without installing or linking anything.
    const dir = "dsh-packages/experimental/client-ui-connectors";
    const root = mkdtempSync(join(FRONTEND_ROOT, dir, ".connector-replay-"));
    const file = (path: string) => join(root, dir, path);
    try {
      for (const path of git(
        "ls-tree",
        "-r",
        "--name-only",
        revision,
        "--",
        dir + "/src",
        dir + "/package.json",
      )
        .trim()
        .split("\n")) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(
          join(root, path),
          execFileSync("git", ["show", `${revision}:frontend/${path}`], { cwd: FRONTEND_ROOT }),
        );
      }
      const local = "tests/import-servers.spec.ts";
      mkdirSync(file("tests"));
      writeFileSync(file(local), "// local port");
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
      const args = ["--from", from, "--tag", lock.importedCommit];
      expect(runOverlays([...args, "--check"])).toBe(0);
      expect(existsSync(file("src/import/kimi-code.ts"))).toBe(false);
      runOverlays([...args, "--write"]);
      for (const path of ["src/types.ts", "src/index.ts"]) {
        expect(readFileSync(file(path), "utf8")).toBe(
          readFileSync(join(FRONTEND_ROOT, dir, path), "utf8"),
        );
      }
      for (const name of ["kimi-code", "antigravity", "zcode"]) {
        for (const path of [`src/import/${name}.ts`, `tests/import-${name}.spec.ts`]) {
          expect(readFileSync(file(path), "utf8")).toBe(
            readFileSync(join(FRONTEND_ROOT, dir, path), "utf8"),
          );
        }
      }
      expect(readFileSync(file("src/import/index.ts"), "utf8")).toContain("kimiCodeAdapter");
      expect(readFileSync(file(local), "utf8")).toBe("// local port");
      expect(existsSync(file("tests/add-server-dialog.client.spec.tsx"))).toBe(false);
      expect(runOverlays([...args, "--write"])).toBe(0);
      writeFileSync(
        join(root, "vitest.config.ts"),
        `export default {test:{include:['${dir}/tests/import-{kimi-code,antigravity,zcode}.spec.ts']}}`,
      );
      const env = { ...process.env };
      for (const key of Object.keys(env)) if (key.startsWith("VITEST")) delete env[key];
      execFileSync("vp", ["test", "run", "--config", "vitest.config.ts"], {
        cwd: root,
        env,
        stdio: "inherit",
      });
    } finally {
      vi.doUnmock("../src/paths.ts");
      rmSync(root, { recursive: true, force: true });
    }
  },
  120000,
);
