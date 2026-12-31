import { test, expect } from "vite-plus/test";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { typertInputs } from "../src/typert.ts";

test("resolve moved packages by identity, rejecting obsolete, incomplete and ambiguous outputs", () => {
  const root = mkdtempSync(join(tmpdir(), "typert-"));
  try {
    const name = "@deepseek-ai/dsh-example";
    const add = (dir: string, id?: string) => {
      const lib = join(root, dir, "lib");
      mkdirSync(lib, { recursive: true });
      if (id) writeFileSync(join(lib, "../package.json"), JSON.stringify({ name: id }));
      writeFileSync(join(lib, "typert.host.js"), "host");
      return lib;
    };
    add("experimental/old");
    add("client/old", "other");
    const resolve = () =>
      typertInputs(root, name + "-vue", ["typert.host.js", "typert.remote-client.js"]);
    expect(resolve).toThrow(/No upstream/);
    const moved = add("new-group/renamed", name);
    expect(resolve).toThrow(/typert.remote-client.js/);
    writeFileSync(join(moved, "typert.remote-client.js"), "remote");
    expect(resolve()).toBe(moved);
    add("another/duplicate", name);
    expect(resolve).toThrow(/Ambiguous/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
