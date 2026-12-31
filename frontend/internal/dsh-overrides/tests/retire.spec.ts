import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, test } from "vite-plus/test";
import { retirePackage } from "../src/retire.ts";

test("retirement requires a removed identity, no outside consumers and an unchanged reviewed tree", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "retire-"));
  const root = join(sandbox, "frontend");
  const directory = "client/example";
  const name = "@deepseek-ai/dsh-client-example";
  const dir = join(root, "dsh-packages", directory);
  const plan = {
    root,
    directory,
    from: "a".repeat(40),
    to: "b".repeat(40),
    before: [{ directory, name }],
    after: [],
  };
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: name + "-vue" }));
    const token = retirePackage(plan);
    expect(existsSync(dir)).toBe(true);
    expect(() =>
      retirePackage({ ...plan, after: [{ directory: "client/moved", name }] }, token),
    ).toThrow("not retired");
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ dependencies: { [name + "-vue"]: "workspace:*" } }),
    );
    expect(() => retirePackage(plan, token)).toThrow("consumer");
    writeFileSync(join(root, "package.json"), "{}");
    writeFileSync(join(dir, ".local"), "keep");
    expect(() => retirePackage(plan, token)).toThrow("review");
    const current = retirePackage(plan);
    expect(() => retirePackage({ ...plan, to: "c".repeat(40) }, current)).toThrow("review");
    const backup = retirePackage(plan, current);
    expect(existsSync(dir)).toBe(false);
    expect(readFileSync(join(backup, ".local"), "utf8")).toBe("keep");
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});
