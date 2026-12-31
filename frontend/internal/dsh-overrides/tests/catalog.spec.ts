import { globSync, readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { expect, test } from "vite-plus/test";
import { parse } from "yaml";

test("reviewed browser services cannot bypass React runtime checks", async () => {
  const { catalogDelta } = await import("../src/catalog-delta.ts");
  const name = "@deepseek-ai/dsh-client-example";
  const service = { name, version: "1.0.0", devDependencies: { react: "*" } };
  const raw = "catalogs:\n  dsh:\n    example: 1\n";
  expect(catalogDelta(raw, [], [service]).review).toEqual([name]);
  expect(catalogDelta(raw, [], [service], [name]).add).toEqual([name]);
  expect(
    catalogDelta(raw, [], [{ ...service, peerDependencies: { react: "*" } }], [name]).review,
  ).toEqual([name]);
});

test("conversation consumes the official trigger service without a parallel service face", () => {
  const root = new URL("../../../dsh-packages/client/ui-conversation/", import.meta.url);
  const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  expect(
    pkg.dsh.client.inject.filter(
      (name: string) => name === "@deepseek-ai/dsh-client-input-trigger",
    ),
  ).toHaveLength(1);
  const hub = readFileSync(new URL("src/client/input/hub.ts", root), "utf8");
  expect(hub).not.toContain("InputTriggerServiceFace");
});

test("split plans reject new cycles through Vue aliases and other planned edges", async () => {
  const { splitDependencies } = await import("../src/catalog-delta.ts");
  const a = "@deepseek-ai/dsh-a",
    b = "@deepseek-ai/dsh-b",
    c = "@deepseek-ai/dsh-c";
  const edges = [`${a} -> ${b}`, `${b} -> ${c}`];
  const version = "1.0.0";
  const args = {
    available: edges,
    pins: {},
    upstream: [
      { name: a, version, devDependencies: { [b]: "workspace:*" } },
      { name: b, version, dependencies: { [c]: "workspace:*" } },
    ],
    local: new Map([
      [a, { name: a + "-vue", version }],
      [b, { name: b + "-vue", version }],
      [c, { name: c, version, devDependencies: { [a + "-vue"]: "workspace:*" } }],
    ]),
  };
  expect(splitDependencies({ ...args, edges: edges.slice(0, 1) }).size).toBe(1);
  for (const order of [edges, edges.toReversed()])
    expect(() => splitDependencies({ ...args, edges: order })).toThrow(
      /cycle.*dsh-a-vue.*dsh-b-vue/,
    );
  expect(args.local.get(a)).toEqual({ name: a + "-vue", version });
});

test("reviewed split edges preserve upstream dependency roles and local Vue supplier names", async () => {
  const { splitDependencies } = await import("../src/catalog-delta.ts");
  const name = "@deepseek-ai/dsh-client-editor";
  const api = "@deepseek-ai/dsh-api-editor";
  const ui = "@deepseek-ai/dsh-client-ui-viewer";
  const host = {
    name,
    version: "1.0.0",
    peerDependencies: { [api]: "workspace:*" },
    dsh: { client: { inject: [ui] } },
    devDependencies: { [api]: "workspace:*", [ui]: "workspace:*" },
  };
  const local = {
    name: name + "-vue",
    version: "1.0.0",
    devDependencies: { vue: "catalog:" },
    dsh: { client: { inject: ["existing"] } },
  };
  const supplier = { name: ui + "-vue", version: "1.0.0" };
  const edges = [`${name} -> ${api}`, `${name} -> ${ui}`];
  const args = {
    edges,
    available: edges,
    upstream: [host],
    local: new Map([
      [name, local],
      [ui, supplier],
    ]),
    pins: { [api]: "1.0.0" },
  };
  const changed = splitDependencies(args).get(name)!;
  expect(changed.dsh?.client?.inject).toEqual(["existing"]);
  const injected = splitDependencies({ ...args, injectEdges: new Set(edges) }).get(name)!;
  expect(injected.dsh?.client?.inject).toEqual(["existing", supplier.name]);
  expect(local.dsh.client.inject).toEqual(["existing"]);
  expect(() =>
    splitDependencies({
      ...args,
      injectEdges: new Set(edges),
      local: new Map([
        [name, { ...local, dsh: { client: { inject: [ui] } } }],
        [ui, supplier],
      ]),
    }),
  ).toThrow("injection conflict");
  expect(changed.peerDependencies).toEqual({ [api]: "catalog:dsh" });
  expect(changed.devDependencies).toEqual({
    vue: "catalog:",
    [api]: "catalog:dsh",
    [supplier.name]: "workspace:*",
  });
  expect(local.devDependencies).toEqual({ vue: "catalog:" });
  expect(
    splitDependencies({
      ...args,
      local: new Map([
        [name, changed],
        [ui, supplier],
      ]),
    }).size,
  ).toBe(0);
  expect(() => splitDependencies({ ...args, pins: {} })).toThrow("supplier");
  expect(() => splitDependencies({ ...args, available: [] })).toThrow("split edge");
  expect(() =>
    splitDependencies({
      ...args,
      local: new Map([
        [name, { ...local, dependencies: { [api]: "1.0.0" } }],
        [ui, supplier],
      ]),
    }),
  ).toThrow("conflict");
});
import { execFileSync } from "node:child_process";

test.skipIf(!process.env.EAP_ARCHIVE_REPLAY)(
  "no retired consumers remain across the historical submodule transition",
  async () => {
    const { assertNoRetiredConsumers } = await import("../src/catalog-delta.ts");
    const { FRONTEND_ROOT } = await import("../src/paths.ts");
    const revision = process.env.EAP_ARCHIVE_REPLAY!;
    if (!/^[a-f0-9]{7,40}$/.test(revision)) throw new Error("Expected frontend commit SHA");
    const from = execFileSync("git", ["rev-parse", `${revision}:deepseek-harness`], {
      cwd: FRONTEND_ROOT,
      encoding: "utf8",
    }).trim();
    const { importedCommit } = JSON.parse(
      readFileSync(join(FRONTEND_ROOT, "upstream-lock.json"), "utf8"),
    );
    expect(() => assertNoRetiredConsumers(from, importedCommit)).not.toThrow();
  },
  60000,
);

test("retired UI checks cover Vue aliases, active configuration, slots and browser fixture paths", async () => {
  const { retiredSurfaceHits } = await import("../src/catalog-delta.ts");
  const root = mkdtempSync(join(tmpdir(), "retired-ui-"));
  const name = "@deepseek-ai/dsh-client-ui-legacy";
  const targets = [{ name, directory: "client/ui-legacy" }];
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ devDependencies: { [`${name}-vue`]: "workspace:*" } }),
    "internal/tsconfig/base.json": '{"paths":["./dsh-packages/client/ui-legacy/src/index.ts"]}',
    "apps/web/tests/focus.e2e.ts": `source('ui-legacy/src/view.css')`,
    "dsh-packages/bundle/web-app/vue.patch.yml": `name: ${name}-vue`,
    "dsh-packages/extensions/runner/src/client/slot-catalog.ts": `['client-ui-legacy LegacyPanel']`,
    "dsh-packages/client/other/src/index.ts": `import '${name}-vue/client'`,
    "apps/web/package.json": JSON.stringify({
      dependencies: { [`${name}-vue-extra`]: "workspace:*" },
    }),
    "tools/upstream-sync/historical-delta.json": name,
    "pnpm-lock.yaml": name,
  };
  try {
    for (const [file, text] of Object.entries(files)) {
      const path = join(root, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
    expect(retiredSurfaceHits(root, targets).map((hit) => hit.split(": ")[0])).toEqual(
      Object.keys(files).slice(0, 6).toSorted(),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test.each([
  "client/ui-conversation",
  "client/ui-model-selection",
  "client/ui-permission-presets",
  "client/ui-message-feedback",
  "experimental/timeline",
  "experimental/client-ui-sidechat",
  "extensions/session-log-export",
])("%s consumes command service declarations without the presentation plugin", (dir) => {
  const root = new URL(`../../../dsh-packages/${dir}/`, import.meta.url);
  const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  const service = "@deepseek-ai/dsh-client-commands";
  expect(pkg.devDependencies[service]).toBe("catalog:dsh");
  expect(pkg.dsh.client.inject).not.toContain("@deepseek-ai/dsh-client-ui-commands-vue");
  const imports = globSync("src/client/*.ts", { cwd: fileURLToPath(root) })
    .map((file) => readFileSync(new URL(file.replaceAll("\\", "/"), root), "utf8"))
    .join("\n");
  expect(imports).toContain(`${service}/client`);
});

test("retired packages remain visible after catalog cleanup, including type-only consumers", async () => {
  const { catalogDelta, removedImports } = await import("../src/catalog-delta.ts");
  const name = "@deepseek-ai/dsh-retired";
  const plan = catalogDelta("catalogs:\n  dsh: {}\n", [{ name, version: "1.0.0" }], []);
  expect(plan.retired).toEqual([name]);
  expect(removedImports(`// import '${name}'\nconst example = '${name}'`, plan.retired)).toEqual(
    [],
  );
  expect(
    removedImports(`import type {A} from '${name}/types'; const x=import('${name}')`, plan.retired),
  ).toEqual([name]);
  expect(removedImports(`export * from '${name}-vue'`, plan.retired)).toEqual([]);
});

const dshPkg = (id: string) => ({ name: `@deepseek-ai/dsh-${id}`, version: "1.0.0" });

test("catalog follows public splits by package identity, not path similarity", async () => {
  const { catalogDelta } = await import("../src/catalog-delta.ts");
  const old = [dshPkg("old"), dshPkg("moved")];
  const next = [
    dshPkg("moved"),
    dshPkg("split"),
    { ...dshPkg("hidden"), private: true },
    { ...dshPkg("view"), devDependencies: { react: "catalog:" } },
  ];
  const raw =
    'catalogs:\n  dsh:\n    "@deepseek-ai/dsh-old": 1.0.0\n    "@deepseek-ai/dsh-moved": 1.0.0\n';
  const plan = catalogDelta(raw, old, next);
  expect(plan.add).toEqual([dshPkg("split").name]);
  expect(plan.retired).toEqual([dshPkg("old").name]);
  expect(plan.review).toEqual([dshPkg("view").name]);
  expect(parse(plan.text).catalogs.dsh).toEqual({
    ...parse(raw).catalogs.dsh,
    [dshPkg("split").name]: "1.0.0",
  });
  expect(catalogDelta(plan.text, old, next).text).toBe(plan.text);
});

test("detects split consumers even without Git renames and after catalog pins exist", async () => {
  const { catalogDelta } = await import("../src/catalog-delta.ts");
  const a = dshPkg("a"),
    b = dshPkg("b"),
    shared = dshPkg("shared"),
    extra = dshPkg("extra");
  const old = [a, b];
  const next = [
    { ...a, dependencies: { [shared.name]: "workspace:*", [extra.name]: "workspace:*" } },
    { ...b, peerDependencies: { [shared.name]: "*" }, devDependencies: { [extra.name]: "*" } },
    shared,
    extra,
  ];
  const raw = 'catalogs:\n  dsh:\n    "@deepseek-ai/dsh-extra": 1.0.0\n';
  const plan = catalogDelta(raw, old, next);
  expect(plan.consumers).toEqual([
    `${a.name} -> ${extra.name}`,
    `${a.name} -> ${shared.name}`,
    `${b.name} -> ${shared.name}`,
  ]);
  expect(plan.development).toEqual([`${b.name} -> ${extra.name}`]);
  expect(catalogDelta(plan.text, next, next).consumers).toEqual([]);
});

test("type inference excludes runtime imports of the same supplier", async () => {
  const { testTypePackages } = await import("../src/catalog-delta.ts");
  const name = "@deepseek-ai/dsh-example";
  const source = `import type { A } from '${name}/types'`;
  expect(testTypePackages(source)).toEqual([name]);
  expect(testTypePackages(`${source}; import '${name}/client'`)).toEqual([]);
  expect(testTypePackages(`${source}; void import('${name}')`)).toEqual([]);
  expect(testTypePackages(`${source}; void import(\`${name}/\${key}\`)`)).toEqual([]);
  expect(testTypePackages(`${source}; require(moduleName)`)).toEqual([]);
  expect(testTypePackages(`${source}; void import('unrelated')`)).toEqual([name]);
  expect(testTypePackages(`// ${source}`)).toEqual([]);
});

test("runtime extractions into existing suppliers can use reviewed split rules", async () => {
  const { catalogDelta, splitDependencies } = await import("../src/catalog-delta.ts");
  const source = { name: "@deepseek-ai/dsh-source", version: "1.0.0" };
  const name = "@deepseek-ai/dsh-shared";
  const supplier = { name, version: "1.0.0" };
  const next = [{ ...source, dependencies: { [name]: "workspace:*" } }, supplier];
  const raw = `catalogs:\n  dsh:\n    "${name}": 1.0.0\n`;
  const plan = catalogDelta(raw, [source, supplier], next);
  const edge = `${source.name} -> ${name}`;
  expect(plan.consumers).toEqual([edge]);
  expect(plan.add).toEqual([]);
  const changes = splitDependencies({
    edges: [edge],
    available: plan.consumers,
    upstream: next,
    local: new Map([[source.name, source]]),
    pins: { [name]: supplier.version },
  });
  expect(changes.get(source.name)?.dependencies).toEqual({ [name]: "catalog:dsh" });
  expect(catalogDelta(raw, next, next).consumers).toEqual([]);
});

test("split review respects local package aliases and Vue supplier names", async () => {
  const { overlayGaps } = await import("../src/catalog-delta.ts");
  const local = new Map([
    ["ui", { name: "ui-vue", version: "1", devDependencies: { "supplier-vue": "workspace:*" } }],
    ["supplier", { name: "supplier-vue", version: "1" }],
  ]);
  expect(overlayGaps(["ui -> supplier", "ui -> missing", "other -> missing"], local)).toEqual([
    "ui-vue -> missing",
  ]);
});

test.each([
  ["ui-chat", "apply", true],
  ["ui-reference", "index", true],
  ["ui-permission-presets", "index", false],
] as const)(
  "%s consumes input contracts independently of the Vue presentation",
  (dir, entry, injected) => {
    const root = new URL(`../../../dsh-packages/client/${dir}/`, import.meta.url);
    const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
    const service = "@deepseek-ai/dsh-client-input-trigger";
    expect(pkg.dsh.client.inject.includes(service)).toBe(injected);
    expect(pkg.dsh.client.inject).not.toContain("@deepseek-ai/dsh-client-ui-input-trigger-vue");
    expect(pkg.devDependencies[service]).toBe("catalog:dsh");
    expect(readFileSync(new URL(`src/client/${entry}.ts`, root), "utf8")).toContain(
      `${service}/client`,
    );
  },
);

test("workspace DSH dependencies use the shared catalog or local packages", () => {
  const root = new URL("../../../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root), "utf8");
  const { packages, catalogs } = parse(read("pnpm-workspace.yaml"));
  const patterns = packages.map((path: string) => `${path}/package.json`);
  const files = globSync(
    patterns.filter((p: string) => !p.startsWith("!")),
    {
      cwd: fileURLToPath(root),
      exclude: patterns.filter((p: string) => p.startsWith("!")).map((p: string) => p.slice(1)),
    },
  );
  expect(files.length).toBeGreaterThan(0);
  const errors = [];
  for (const file of ["package.json", ...files]) {
    const manifest = JSON.parse(read(file));
    for (const field of [
      "dependencies",
      "devDependencies",
      "optionalDependencies",
      "peerDependencies",
    ]) {
      for (const [name, spec] of Object.entries<string>(manifest[field] ?? {})) {
        if (!name.startsWith("@deepseek-ai/dsh-") || spec.startsWith("workspace:")) continue;
        // A peer compatibility range is a contract, not an installation pin.
        if (field === "peerDependencies" && !/^\d/.test(spec) && !spec.startsWith("catalog:"))
          continue;
        if (spec !== "catalog:dsh" || !catalogs.dsh[name])
          errors.push(`${file} ${field} ${name}: ${spec}`);
      }
    }
  }
  expect(errors).toEqual([]);
});
