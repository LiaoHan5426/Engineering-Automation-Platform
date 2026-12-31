import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

// Bootstrap must work before the target workspace has installed dependencies.
const root = mkdtempSync(join(tmpdir(), "overrides bootstrap-"));
try {
  const tool = join(root, "internal/dsh-overrides");
  for (const dir of ["dist", "bin"]) mkdirSync(join(tool, dir), { recursive: true });
  for (const path of ["dist/cli.mjs", "bin/dsh-overrides.mjs"])
    copyFileSync(new URL(`../${path}`, import.meta.url), join(tool, path));
  writeFileSync(join(root, "pnpm-workspace.yaml"), "packages: []\n");
  const help = (path) =>
    execFileSync(process.execPath, [join(tool, path), "--help"], { cwd: root, encoding: "utf8" });
  const direct = help("dist/cli.mjs");
  assert.match(direct, /upgrade <version>/);
  assert.equal(help("bin/dsh-overrides.mjs"), direct);
} finally {
  rmSync(root, { recursive: true, force: true });
}
