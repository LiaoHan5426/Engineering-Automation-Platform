import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tar from "tar";
import { expect, test, vi } from "vite-plus/test";

test.each(["runtime", "static", "hybrid", "locale"])(
  "same-name %s refresh follows policy even with a bundled manifest",
  async (mode) => {
    vi.resetModules();
    const root = mkdtempSync(join(tmpdir(), "archive-refresh-"));
    const local = join(root, "local");
    const dist = join(root, "dist");
    const name = "example-1.0.0.tgz";
    try {
      vi.doMock("../src/paths.ts", () => ({ TARBALLS_DIR: local, HARNESS_DIST_NPM: dist }));
      vi.doMock("../src/policy.ts", () => ({
        tarballPolicy: () => [{ slug: "example", mode }],
      }));
      const { migrateSingleTarball } = await import("../src/upgrade-baseline.ts");
      for (const dir of [local, dist]) {
        const lib = join(dir, "package/lib");
        mkdirSync(lib, { recursive: true });
        writeFileSync(
          join(lib, "index.js"),
          dir === local ? "old __$dsh_client_module_manifest" : "new",
        );
        writeFileSync(join(lib, "client.js"), dir === local ? "vue" : "original");
        await tar.c({ cwd: dir, file: join(dir, name), gzip: true }, ["package"]);
      }
      await migrateSingleTarball(name, "1.0.0", "1.0.0");
      expect(readdirSync(local).toSorted()).toEqual([name, "package"]);
      await tar.x({ cwd: root, file: join(local, name), strict: true });
      expect(readFileSync(join(root, "package/lib/index.js"), "utf8")).toBe("new");
      expect(readFileSync(join(root, "package/lib/client.js"), "utf8")).toBe(
        mode === "hybrid" || mode === "locale" ? "vue" : "original",
      );
      const identical = readFileSync(join(local, name)).equals(readFileSync(join(dist, name)));
      expect(identical).toBe(mode === "runtime" || mode === "static");
    } finally {
      vi.doUnmock("../src/paths.ts");
      vi.doUnmock("../src/policy.ts");
      rmSync(root, { recursive: true, force: true });
    }
  },
);
