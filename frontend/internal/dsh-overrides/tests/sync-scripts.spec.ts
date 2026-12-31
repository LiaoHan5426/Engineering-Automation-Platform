import { expect, test } from "vite-plus/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "../src/paths.ts";
import { mapTestImports } from "../src/overlay.ts";
import { scriptAction, planMirror } from "../src/sync-scripts.ts";

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: HARNESS_DIR, encoding: "utf8" });

test.skipIf(!process.env.EAP_ARCHIVE_REPLAY)(
  "fresh mirror projection matches reviewed workspace files",
  () => {
    const lock = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8"));
    const files = git(
      "ls-tree",
      "-r",
      "--name-only",
      lock.importedCommit,
      "--",
      ...lock.mirroredPackages,
    )
      .trim()
      .split("\n");
    const differences = [];
    for (const file of files) {
      const raw = git("show", `${lock.importedCommit}:${file}`);
      const source = file.includes("/tests/") ? mapTestImports(raw, lock.mirroredTestImports) : raw;
      const local = file.replace(/^packages\//, "dsh-packages/");
      if (
        planMirror(undefined, undefined, source, local).target !==
        readFileSync(join(FRONTEND_ROOT, local), "utf8").replaceAll("\r\n", "\n")
      )
        differences.push(file);
    }
    expect(differences).toEqual([]);
  },
  120000,
);

test("new and raw updated mirrors are formatted and replayable before advancing the lock", () => {
  const file = "apps/example/src/new.ts";
  const source = "export const mode = 'preview'\n";
  const target = 'export const mode = "preview";\n';
  expect(planMirror(undefined, undefined, source, file)).toEqual({ action: "create", target });
  expect(planMirror("old", "old", source, file)).toEqual({ action: "update", target });
  expect(scriptAction(target, undefined, source, file)).toBe("keep");
  expect(scriptAction(target + "// local", undefined, source, file)).toBe("conflict");
  expect(planMirror(undefined, undefined, source, "fixture.txt").target).toBe(source);
});

test("only the exact workspace formatter output is recognized for code", () => {
  const file = "apps/example/src/publish.ts";
  const upstream = "export const mode = 'preview'\n";
  const formatted = 'export const mode = "preview";\n';
  expect(scriptAction(formatted, upstream, upstream, file)).toBe("keep");
  expect(scriptAction(formatted.replace("preview", "publish"), upstream, upstream, file)).toBe(
    "conflict",
  );
  expect(scriptAction(formatted, upstream, undefined, file)).toBe("conflict");
});

test("Markdown front matter separation is formatting, not a local rewrite", () => {
  const upstream = "---\nkind: library\n---\n# Title\n\nBody\n";
  const formatted = upstream.replace("# Title", "\n# Title");
  const file = "apps/example/README.zh.md";
  expect(scriptAction(formatted, upstream, upstream, file)).toBe("keep");
  expect(scriptAction(formatted, upstream, upstream + "Next\n", file)).toBe("update");
  expect(scriptAction(formatted, upstream, undefined, file)).toBe("conflict");
  expect(scriptAction(formatted, upstream, upstream, "example.txt")).toBe("conflict");
  expect(scriptAction(formatted.replace("Body", "\nBody"), upstream, upstream, file)).toBe(
    "conflict",
  );
  expect(scriptAction(formatted.replace("library", "other"), upstream, upstream, file)).toBe(
    "conflict",
  );
});

test("mirror only removes pristine retired files and never replaces local additions", () => {
  expect(scriptAction("old", "old", undefined)).toBe("remove");
  expect(scriptAction("local", "old", undefined)).toBe("conflict");
  expect(scriptAction(undefined, "old", undefined)).toBe("keep");
  expect(scriptAction("local", undefined, "new")).toBe("conflict");
});

test("restore missing helpers and upgrade pristine copies only", () => {
  expect(scriptAction(undefined, "old", "new")).toBe("create");
  expect(scriptAction("old\r\n", "old\n", "new")).toBe("update");
  expect(scriptAction("new", "old", "new")).toBe("keep");
  expect(scriptAction("custom", "old", "new")).toBe("conflict");
});
