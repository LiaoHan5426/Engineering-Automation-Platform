import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "../src/paths.ts";
import { replayPolicy } from "./replay-policy.ts";
import { reviewedCua } from "./reviewed.mjs";
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: FRONTEND_ROOT, encoding: "utf8" });
const revision = process.env.EAP_ARCHIVE_REPLAY;
test.skipIf(!revision)(
  "CUA protocol, guidance and coordinate tests migrate together across the package alias",
  async () => {
    if (!revision || !/^[a-f0-9]{7,40}$/.test(revision))
      throw new Error("Expected frontend commit SHA");
    const dir = "dsh-packages/experimental/cua";
    const root = mkdtempSync(join(FRONTEND_ROOT, dir, "tests", "cua-replay-"));
    const lock = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8"));
    const file = (p: string) => join(root, dir, p);
    const specs = ["protocol", "action-schema", "coordinates", "native-schema", "api"].map(
      (n) => `tests/${n}.spec.ts`,
    );
    try {
      const paths = [
        "package.json",
        ...specs,
        ...git("ls-tree", "--full-tree", "--name-only", `${revision}:frontend/${dir}/src`)
          .trim()
          .split("\n")
          .filter((n) => n.endsWith(".ts"))
          .map((n) => "src/" + n),
      ];
      for (const p of paths) {
        mkdirSync(dirname(file(p)), { recursive: true });
        writeFileSync(file(p), git("show", `${revision}:frontend/${dir}/${p}`));
      }
      for (const [path, text] of reviewedCua(FRONTEND_ROOT, lock.importedCommit))
        writeFileSync(file(path), text);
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
      const protocol = file("src/protocol.ts");
      const original = readFileSync(protocol, "utf8");
      writeFileSync(protocol, original + "// local\n");
      expect(() => runOverlays(args)).toThrow("local divergence");
      expect(readFileSync(file("src/guidance.ts"), "utf8")).not.toContain("MOTION_DESCRIPTION");
      writeFileSync(protocol, original);
      runOverlays(args);
      runOverlays(args);
      expect(readFileSync(file("tests/progressive-disclosure.spec.ts"), "utf8")).toContain(
        "COMPUTER_USE_DISCLOSURE_DESCRIPTION",
      );
      for (const p of [
        "src/protocol.ts",
        "src/tool-registration.ts",
        "src/guidance.ts",
        "src/api.ts",
        "src/native-schema.ts",
        "src/types.ts",
        "src/coordinates.ts",
        ...specs,
      ])
        expect(readFileSync(file(p), "utf8")).toBe(
          readFileSync(join(FRONTEND_ROOT, dir, p), "utf8")
            .replaceAll("\r\n", "\n")
            .replaceAll("from 'vitest'", "from 'vite-plus/test'"),
        );
      const env = { ...process.env };
      for (const key of Object.keys(env)) if (key.startsWith("VITEST")) delete env[key];
      execFileSync("vp", ["test", "run", "--config", "vitest.config.ts", basename(root)], {
        cwd: FRONTEND_ROOT,
        env,
        stdio: "inherit",
      });
    } finally {
      vi.doUnmock("../src/paths.ts");
      rmSync(root, { recursive: true, force: true });
    }
  },
  90000,
);
