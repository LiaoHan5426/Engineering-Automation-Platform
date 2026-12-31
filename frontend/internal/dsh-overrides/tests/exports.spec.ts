import { test, expect } from "vite-plus/test";
import { execFileSync } from "node:child_process";
import { FRONTEND_ROOT, UPSTREAM_LOCK } from "../src/paths.ts";
import { readFileSync } from "node:fs";
import { inventory, removedSubpaths } from "../src/catalog-delta.ts";

test("removed subpaths respect exact names, wildcard replacements and null exclusions", () => {
  const name = "@deepseek-ai/dsh-example";
  const source = `import type {} from '${name}/a';export * from '${name}/abc';import('${name}/client/x');require('${name}/client/y'); // import '${name}/ignored'`;
  const old = [
    { name, exports: { "./a": "./x", "./abc": "./abc", "./client/*": "./*", "./ignored": "./i" } },
  ];
  const next = [
    { name, exports: { "./abc": "./abc", "./client/*": "./v2/*", "./client/y": null } },
  ];
  expect(removedSubpaths(old, next)(source)).toEqual([name + "/a", name + "/client/y"]);
  expect(removedSubpaths(old, [])(source)).toEqual([]);
  expect(removedSubpaths(old, [{ name, exports: { "./*": "./lib/*" } }])(source)).toEqual([]);
});

const rev = process.env.EAP_ARCHIVE_REPLAY;
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: FRONTEND_ROOT, encoding: "utf8" }).trim();
test.skipIf(!rev)(
  "historical imports hit all eight session directory consumers",
  () => {
    if (!rev || !/^[a-f0-9]{7,40}$/.test(rev)) throw new Error("Expected SHA");
    const from = git("rev-parse", `${rev}:deepseek-harness`);
    const to = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8")).importedCommit;
    const detect = removedSubpaths(inventory(from), inventory(to));
    expect(
      detect(git("show", `${rev}:frontend/dsh-packages/experimental/cua/src/access.ts`)),
    ).toContain("@deepseek-ai/dsh-ptc-runtime-node/configuration");
    const path = "@deepseek-ai/dsh-api-session-controller/client/directories";
    const files = git("grep", "-l", path, rev, "--", "dsh-packages").split("\n");
    expect(files).toHaveLength(8);
    for (const file of files)
      expect(detect(git("show", file.replace(`${rev}:`, `${rev}:frontend/`)))).toContain(path);
  },
  60000,
);
