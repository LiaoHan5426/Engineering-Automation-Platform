import { execFileSync } from "node:child_process";
import { replayPolicy } from "./replay-policy.ts";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "../src/paths.ts";

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: FRONTEND_ROOT, encoding: "utf8" });
const revision = process.env.EAP_ARCHIVE_REPLAY;
test.skipIf(!revision)(
  "upgrades preview reads and real worker tests together from historical blobs",
  async () => {
    if (!revision || !/^[a-f0-9]{7,40}$/.test(revision))
      throw new Error("Expected frontend commit SHA");
    const from = git("rev-parse", `${revision}:deepseek-harness`).trim();
    const lock = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8"));
    const dir = "dsh-packages/client/ui-sidebar-documentpreview";
    const root = mkdtempSync(join(FRONTEND_ROOT, dir, ".preview-replay-"));
    const paths = [
      "src/client/face.ts",
      "src/client/rpc.ts",
      "src/client/zoom/ZoomViewport.module.css",
      "tests/config.host.spec.ts",
      "tests/rpc.client.spec.ts",
      "tests/pdf-fixture.ts",
      "tests/pdf-smoke.client.spec.ts",
    ];
    const file = (path: string) => join(root, dir, path);
    try {
      for (const path of [
        ...paths,
        "package.json",
        "tests/fixtures.client.ts",
        "src/index.ts",
        "src/defaults.ts",
        "src/client/index.ts",
        "src/client/store.ts",
        "src/client/document/registry.ts",
        "src/client/document/resource-group.ts",
      ]) {
        mkdirSync(dirname(file(path)), { recursive: true });
        writeFileSync(file(path), git("show", `${revision}:frontend/${dir}/${path}`));
      }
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
      const snapshot = () => paths.map((path) => readFileSync(file(path), "utf8"));
      const before = snapshot();
      expect(runOverlays([...args, "--check"])).toBe(0);
      expect(snapshot()).toEqual(before);
      expect(runOverlays([...args, "--write"])).toBe(0);
      const after = snapshot();
      for (const [i, path] of paths.entries()) {
        expect(after[i]).not.toBe(before[i]);
        expect(after[i]).toBe(
          readFileSync(join(FRONTEND_ROOT, dir, path), "utf8").replaceAll("\r\n", "\n"),
        );
      }
      expect(runOverlays([...args, "--write"])).toBe(0);
      expect(snapshot()).toEqual(after);
    } finally {
      vi.doUnmock("../src/paths.ts");
      rmSync(root, { recursive: true, force: true });
    }
  },
  120000,
);
