import { expect, test } from "vite-plus/test";
import { verifyCatalogPins, versionPlan } from "../src/version-plan.ts";
import { linkSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test.each(["pnpm-workspace.yaml", "apps/a/package.json"])(
  "catalog checks and projected plans reject linked %s",
  (file) => {
    const root = mkdtempSync(join(tmpdir(), "linked-catalog-"));
    try {
      const yaml = "packages: ['apps/*']\ncatalogs:\n  dsh:\n    '@deepseek-ai/dsh': 1.0.0\n";
      mkdirSync(join(root, "apps/a"), { recursive: true });
      for (const name of [
        "package.json",
        "apps/a/package.json",
        "migration.json",
        "pnpm-workspace.yaml",
      ])
        writeFileSync(join(root, name), name.endsWith(".yaml") ? yaml : "{}");
      linkSync(join(root, file), join(root, "other"));
      expect.soft(() => verifyCatalogPins(root)).toThrow("Linked manifest");
      expect(() =>
        versionPlan(root, "1.0.0", "2.0.0", { migrationManifest: "migration.json" }, yaml),
      ).toThrow("Linked manifest");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);

test("only DSH release fields in declared workspaces and catalog are planned", () => {
  const root = mkdtempSync(join(tmpdir(), "version-plan-"));
  const put = (file: string, text: string) => writeFileSync(join(root, file), text);
  try {
    const pkg = {
      name: "@deepseek-ai/dsh-example",
      version: "1.2.3",
      description: "1.2.3",
      dependencies: { other: "1.2.3" },
    };
    put("package.json", JSON.stringify({ ...pkg, workspaces: ["apps/*", "!apps/excluded"] }));
    for (const dir of ["apps/a", "apps/b", "apps/excluded", ".dsh-home/profiles/web"]) {
      mkdirSync(join(root, dir), { recursive: true });
      put(
        dir + "/package.json",
        JSON.stringify(dir === "apps/b" ? { ...pkg, name: "@eap/example" } : pkg),
      );
    }
    put(
      "pnpm-workspace.yaml",
      `packages: ['apps/*', '!apps/excluded']\ncatalogs:\n  dsh:\n    "@deepseek-ai/dsh": '1.2.3' # 1.2.3\n    other: 1.2.3\n`,
    );
    const lock = { migrationManifest: "apps/policy.json" };
    put(
      lock.migrationManifest,
      JSON.stringify({
        features: { test: { local: "@deepseek-ai/dsh-client-store@1.2.3", note: "1.2.3" } },
      }),
    );
    put(
      "apps/b/package.json",
      JSON.stringify({
        name: "@eap/example",
        peerDependencies: { "@deepseek-ai/dsh": "1.2.3", other: "1.2.3" },
        optionalDependencies: { "@deepseek-ai/dsh": "2.0.0-rc.1", other: "2.0.0-rc.1" },
        devDependencies: { "@deepseek-ai/dsh": "workspace:*" },
      }),
    );
    const plan = versionPlan(root, "1.2.3", "2.0.0-rc.1", lock);
    const old = readFileSync(join(root, "apps/b/package.json"), "utf8");
    const pin = '"@deepseek-ai/dsh":"1.2.3"';
    put("apps/b/package.json", old.replace(pin, `${pin},${pin}`));
    expect(versionPlan(root, "1.2.3", "2.0.0-rc.1", lock).get("apps/b/package.json")).toBe(
      plan.get("apps/b/package.json"),
    );
    put("apps/b/package.json", old.replace(pin, `"@deepseek-ai/dsh":"workspace:*",${pin}`));
    expect(() => versionPlan(root, "1.2.3", "2.0.0-rc.1", lock)).toThrow("Conflicting dependency");
    put("apps/b/package.json", old);
    expect(() => verifyCatalogPins(root)).toThrow(
      "apps/b/package.json:optionalDependencies:@deepseek-ai/dsh",
    );
    expect(JSON.parse(plan.get("apps/b/package.json")!)).toEqual({
      name: "@eap/example",
      peerDependencies: { "@deepseek-ai/dsh": "catalog:dsh", other: "1.2.3" },
      optionalDependencies: { "@deepseek-ai/dsh": "catalog:dsh", other: "2.0.0-rc.1" },
      devDependencies: { "@deepseek-ai/dsh": "workspace:*" },
    });
    expect(() =>
      versionPlan(root, "1.2.3", "2.0.0", { migrationManifest: "..\\outside.json" }),
    ).toThrow("Unsafe");
    expect([...plan.keys()].toSorted()).toEqual([
      "apps/a/package.json",
      "apps/b/package.json",
      lock.migrationManifest,
      "package.json",
      "pnpm-workspace.yaml",
    ]);
    expect(JSON.parse(plan.get("apps/a/package.json")!)).toEqual({ ...pkg, version: "2.0.0-rc.1" });
    expect(plan.get("pnpm-workspace.yaml")).toContain("'2.0.0-rc.1' # 1.2.3\n    other: 1.2.3");
    expect(JSON.parse(plan.get(lock.migrationManifest)!).features.test).toEqual({
      local: "@deepseek-ai/dsh-client-store@2.0.0-rc.1",
      note: "1.2.3",
    });
    expect(readFileSync(join(root, "apps/a/package.json"), "utf8")).toBe(JSON.stringify(pkg));
    for (const [file, text] of plan) put(file, text);
    expect(() => verifyCatalogPins(root)).not.toThrow();
    expect(versionPlan(root, "2.0.0-rc.1", "2.0.0-rc.1", lock).size).toBe(0);
    put(
      "apps/a/package.json",
      JSON.stringify({ dependencies: { "@deepseek-ai/dsh": "2.0.0-rc.1" } }),
    );
    const repair = versionPlan(root, "2.0.0-rc.1", "2.0.0-rc.1", lock);
    expect([...repair.keys()]).toEqual(["apps/a/package.json"]);
    expect(JSON.parse(repair.get("apps/a/package.json")!).dependencies["@deepseek-ai/dsh"]).toBe(
      "catalog:dsh",
    );
    put("apps/a/package.json", repair.get("apps/a/package.json")!);
    put("package.json", JSON.stringify({ workspaces: ["apps/excluded"] }));
    put(
      "apps/excluded/package.json",
      JSON.stringify({ dependencies: { "@deepseek-ai/dsh": "2.0.0-rc.1" } }),
    );
    put(
      "apps/b/package.json",
      JSON.stringify({ dependencies: { "@deepseek-ai/dsh-new": "catalog:dsh" } }),
    );
    expect(() => verifyCatalogPins(root)).toThrow(
      "Missing catalog:dsh entry: apps/b/package.json:dependencies:@deepseek-ai/dsh-new",
    );
    expect(() => versionPlan(root, "2.0.0-rc.1", "2.0.0-rc.1", lock)).toThrow(
      "Missing catalog:dsh entry",
    );
    const projected =
      readFileSync(join(root, "pnpm-workspace.yaml"), "utf8") +
      `    "@deepseek-ai/dsh-new": '2.0.0-rc.1'\n`;
    expect(versionPlan(root, "2.0.0-rc.1", "2.0.0-rc.1", lock, projected).size).toBe(0);
    expect(() => verifyCatalogPins(root)).toThrow("Missing catalog:dsh entry");
    put(
      "apps/b/package.json",
      JSON.stringify({ dependencies: { "@deepseek-ai/dsh": "2.0.0-rc.1" } }),
    );
    expect([...versionPlan(root, "2.0.0-rc.1", "2.0.0-rc.1", lock).keys()]).toEqual([
      "apps/b/package.json",
    ]);
    put(
      "apps/b/package.json",
      '{"dependencies":{"@deepseek-ai/dsh":"1.0.0","@deepseek-ai/dsh":"catalog:dsh"}}',
    );
    expect(() => verifyCatalogPins(root)).toThrow("Conflicting dependency");
    put(
      "apps/b/package.json",
      '{"dependencies":{"@deepseek-ai/dsh":"catalog:dsh","@deepseek-ai/dsh":"catalog:dsh"}}',
    );
    expect(() => verifyCatalogPins(root)).toThrow("Duplicate dependency");
    put("apps/b/package.json", '{"dependencies":{"@deepseek-ai/dsh":"1.0.0"},"dependencies":{}}');
    expect(() => verifyCatalogPins(root)).toThrow("Map keys must be unique");
    expect(() => versionPlan(root, "2.0.0-rc.1", "2.0.0", lock)).toThrow("Map keys must be unique");
    for (const [name, version] of [
      ["@deepseek-ai/dsh", "1.0.0"],
      ["@deepseek-ai/dsh-new", "2.0.0-rc.1"],
      ["@deepseek-ai/dsh", "1.0.0+local"],
      ["@deepseek-ai/dsh", "^2.0.0-rc.1"],
      ["@deepseek-ai/dsh", "latest"],
      ["@deepseek-ai/dsh", "catalog:other"],
      ["@deepseek-ai/dsh", "workspace:1.0.0"],
    ] as const) {
      const raw = JSON.stringify({
        devDependencies: { [name]: version },
        peerDependencies: { [name]: "workspace:*" },
      });
      put("apps/b/package.json", raw);
      const path = `apps/b/package.json:devDependencies:${name}`;
      expect(() => versionPlan(root, "2.0.0-rc.1", "2.0.0", lock)).toThrow(path);
      expect(() => verifyCatalogPins(root)).toThrow(path);
      expect(readFileSync(join(root, "apps/b/package.json"), "utf8")).toBe(raw);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
