import { expect, test } from "vite-plus/test";
import { verifyServiceKeys, verifyHybridUpgrade } from "../src/verify-overrides.ts";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as tar from "tar";

test("preflight checks retained Vue code against incoming source, not incoming code", () => {
  const root = mkdtempSync(join(tmpdir(), "hybrid-check-"));
  try {
    const pack = (name: string, key: string) => {
      const file = join(root, name + ".tgz");
      for (const path of ["lib", "src/client"])
        mkdirSync(join(root, "package", path), { recursive: true });
      const content = `super(ctx, '${key}')`;
      writeFileSync(join(root, "package/lib/client.js"), content);
      writeFileSync(join(root, "package/src/client/service.ts"), content);
      tar.c({ file, cwd: root, gzip: true, sync: true }, ["package"]);
      return file;
    };
    const old = pack("old", "panel.status");
    const next = pack("next", "panel:status");
    const original = readFileSync(old);
    expect(() => verifyHybridUpgrade(old, next)).toThrow("panel:status");
    expect(readFileSync(old)).toEqual(original);
    expect(() => verifyHybridUpgrade(next, next)).not.toThrow();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("preserved clients must register the namespaced service used by the new Host contract", () => {
  const src = `super(ctx, 'panel:status')`;
  expect(() =>
    verifyServiceKeys("fixture", src, "super(c,`panel.status`); ctx.panel.status"),
  ).toThrow("panel:status");
  expect(() =>
    verifyServiceKeys("fixture", src, "super(c,`panel:status`); ctx.panel.status"),
  ).not.toThrow();
});
