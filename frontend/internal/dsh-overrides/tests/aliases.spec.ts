import { execFileSync } from "node:child_process";
import { test, expect } from "vite-plus/test";
import { pruneAliases } from "../src/aliases.ts";
import { inventory } from "../src/catalog-delta.ts";
import { FRONTEND_ROOT, HARNESS_DIR } from "../src/paths.ts";

test("prunes duplicate retired paths but preserves custom targets and unrelated keys", () => {
  const row = { name: "@deepseek-ai/dsh-old", directory: "client/old" };
  const line = `  "${row.name}/client": ["./packages/client/old/src/client.ts"],\r\n`;
  const start = `{"compilerOptions":{"paths":{\r\n`;
  const end = `  "${row.name}":["./custom"],"keep":[]}},"other":{"${row.name}":[]}}`;
  const text = start + line + line + end;
  expect(pruneAliases(text, [row], []).text).toBe(start + end);
  expect(pruneAliases(text, [row], [{ ...row, directory: "client/moved" }]).text).toBe(text);
  expect(pruneAliases(text, [row], [{ ...row, name: "replacement" }]).text).toBe(text);
});

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: FRONTEND_ROOT, encoding: "utf8" });

const rev = process.env.EAP_ARCHIVE_REPLAY;
test.skipIf(!rev)(
  "historical compiler paths lose fourteen retired declarations exactly once",
  () => {
    if (!rev || !/^[a-f0-9]{7,40}$/.test(rev)) throw new Error("Expected SHA");
    const before = inventory(git("rev-parse", `${rev}:deepseek-harness`).trim());
    const after = inventory(
      execFileSync("git", ["rev-parse", "HEAD"], { cwd: HARNESS_DIR, encoding: "utf8" }).trim(),
    );
    const text = git("show", `${rev}:frontend/internal/tsconfig/base.json`);
    const plan = pruneAliases(text, before, after);
    expect(plan.keys).toHaveLength(14);
    expect(pruneAliases(plan.text, before, after).keys).toEqual([]);
  },
);
