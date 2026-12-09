import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const FRONTEND_ROOT = resolve(import.meta.dirname, "../..");

describe("06 repository layout and manifest contract", () => {
  it("maintains the required adapter, vue-ui, tools, and tests directories", () => {
    const required = [
      "packages/client/connection",
      "packages/client/store",
      "packages/client/ui-slots",
      "packages/client/ui-vue",
      "packages/client/ui-renderer-vue",
      "packages/vue-ui/primitives",
      "packages/vue-ui/theme",
      "packages/vue-ui/layout",
      "packages/vue-ui/chat",
      "packages/vue-ui/workspace",
      "packages/vue-ui/settings",
      "packages/vue-ui/plugins",
      "tools/upstream-sync",
      "tools/change-analyzer",
      "tools/react-to-vue",
      "tools/compatibility-check",
      "tests/contract",
      "tests/replay",
      "tests/visual",
      "tests/e2e",
      "upstream-lock.json",
      "migration-manifest.json",
      "AGENTS.md",
    ];
    for (const rel of required) {
      expect(existsSync(resolve(FRONTEND_ROOT, rel)), `missing ${rel}`).toBe(true);
    }
  });

  it("maps migration-manifest local targets to existing files or directories", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(FRONTEND_ROOT, "migration-manifest.json"), "utf8"),
    ) as { features: Record<string, { local: string }> };
    for (const [feature, entry] of Object.entries(manifest.features)) {
      expect(existsSync(resolve(FRONTEND_ROOT, entry.local)), `${feature}: ${entry.local}`).toBe(true);
    }
  });
});
