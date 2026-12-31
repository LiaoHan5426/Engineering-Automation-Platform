import { expect, test } from "vite-plus/test";
import { adaptSource } from "../src/source-adaptation.ts";
import {
  mapTestImports,
  overlayAction,
  approvedUpdate,
  classifyTest,
  splitTestImports,
  checkRetainedTest,
  fixtureDisposition,
  isPluginMetadata,
} from "../src/overlay.ts";
import { resolve } from "node:path";
import { FRONTEND_ROOT } from "../src/paths.ts";

const json = (value: object) => JSON.stringify(value, null, 2) + "\n";

test("automatic plugin metadata follows only literal titles and descriptions", () => {
  const meta = { title: "工具", description: "插件说明" };
  expect(isPluginMetadata(json({ meta }))).toBe(true);
  for (const text of [
    "{",
    "null",
    json({ meta, settings: {} }),
    json({ meta: { ...meta, enabled: true } }),
    json({ meta: { title: "Tool" } }),
    json({ meta: { ...meta, title: " " } }),
    json({ meta: { ...meta, description: "{name}" } }),
    json({ meta }).replace('"title":', '"title": "hidden", "title":'),
  ])
    expect(isPluginMetadata(text)).toBe(false);
});

test("fixture exceptions require an identical shared file or an absent Vitest alias", async () => {
  const fs = await import("node:fs");
  const root = fs.mkdtempSync(resolve((await import("node:os")).tmpdir(), "fixture-review-"));
  try {
    const pkg = resolve(root, "dsh-packages");
    const reuse = "client/shared/tests/helper.ts";
    fs.mkdirSync(resolve(pkg, "client/shared/tests"), { recursive: true });
    fs.writeFileSync(resolve(pkg, reuse), "");
    const item = {
      path: "client/new/tests/helper.ts",
      before: null,
      after: "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391",
      reason: "shared helper",
      fixture: { reuse },
    };
    expect(fixtureDisposition(pkg, item)).toBe("shared");
    fs.writeFileSync(resolve(pkg, reuse), "changed");
    expect(() => fixtureDisposition(pkg, item)).toThrow("fixture mismatch");
    expect(() =>
      fixtureDisposition(pkg, { ...item, path: "client/new/tests/helper.spec.ts" }),
    ).toThrow("Invalid fixture");
    const alias = { ...item, fixture: { unusedAlias: "@deepseek-ai/dsh-test/remote" } };
    fs.writeFileSync(resolve(root, "vitest.config.ts"), "");
    expect(fixtureDisposition(pkg, alias)).toBe("unused-alias");
    fs.writeFileSync(resolve(root, "vitest.config.ts"), alias.fixture.unusedAlias);
    expect(() => fixtureDisposition(pkg, alias)).toThrow("alias in use");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("retaining Vue assertions requires a reason and a deletion-only upstream update", () => {
  const old = "setup()\nexpect(notice)\nfinish()\n";
  const next = "setup()\nfinish()\n";
  expect(() => checkRetainedTest(old, next, "Vue still renders the notice")).not.toThrow();
  for (const changed of [
    old,
    "",
    next + "extra()\n",
    "finish()\nsetup()\n",
    "setup()\nsetup()\n",
  ]) {
    expect(() => checkRetainedTest(old, changed, "Vue notice")).toThrow(
      /nonempty test update|only support deleted lines/,
    );
  }
  expect(() => checkRetainedTest(old, next, "  ")).toThrow("Expected a reason");
});

test("split tests cannot borrow an ancestor install or an aliased package", async () => {
  const fs = await import("node:fs");
  const root = fs.mkdtempSync(resolve((await import("node:os")).tmpdir(), "split-owner-"));
  const manifest = (dir: string, data: object) => {
    fs.mkdirSync(resolve(root, dir), { recursive: true });
    fs.writeFileSync(resolve(root, dir, "package.json"), JSON.stringify(data));
  };
  try {
    for (const dir of ["old", "new"]) manifest(dir, { devDependencies: { editor: "^1.0.0" } });
    const check = () => [...splitTestImports(root, "new", ["old"], "import 'editor'")];
    for (const dir of ["node_modules/editor", "old/node_modules/editor"]) {
      manifest(dir, { name: dir.startsWith("old") ? "other" : "editor" });
      fs.writeFileSync(resolve(root, dir, "index.js"), "");
      expect(check()).toEqual([]);
    }
    manifest("old/node_modules/editor", { name: "editor" });
    expect(check()).toEqual(["editor"]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("new package tests can defer only matching installed external roots", () => {
  const root = resolve(FRONTEND_ROOT, "dsh-packages");
  const names = [
    "@codemirror/state",
    "@codemirror/view",
    "@codemirror/search",
    "@codemirror/language",
    "@lezer/highlight",
  ];
  const source = [...names, "@codemirror/state/private", "@deepseek-ai/dsh-session", "unknown"]
    .map((n) => `import '${n}'`)
    .join(";");
  expect([
    ...splitTestImports(
      root,
      "client/ui-code-viewer",
      ["client/ui-sidebar-documentpreview"],
      source,
    ),
  ]).toEqual(names);
  expect(splitTestImports(root, "client/ui-code-viewer", [], source).size).toBe(0);
});

test("map static import.meta.resolve targets but not unrelated calls or text", () => {
  const meta = ["import", "meta", "resolve"].join(".");
  const rest = `; other.resolve('old'); ${meta}(variable); // ${meta}('old')`;
  expect(mapTestImports(`${meta}('old')${rest}`, { old: "new" })).toBe(`${meta}('new')${rest}`);
});

test("a newly reviewed fix for unchanged code requires one match on both sides", () => {
  const rules = { "report(error)": { afterText: "if (active) report(error)" } };
  const old = "report(error)\n// old";
  expect(adaptSource("a.ts", old, rules, "before")).toBe(old);
  expect(adaptSource("a.ts", "report(error)\n// new", rules, "after")).toBe(
    "if (active) report(error)\n// new",
  );
  for (const side of ["before", "after"] as const) {
    for (const bad of ["", old + old])
      expect(() => adaptSource("a.ts", bad, rules, side)).toThrow("Ambiguous");
  }
});

test("target-only literal edits reject old matches, absent targets and duplicates", () => {
  const rules = { "state === Enum.X": { addedText: "state === (5 satisfies Enum.X)" } };
  const source = "state === Enum.X";
  expect(adaptSource("a.ts", "old", rules, "before")).toBe("old");
  expect(adaptSource("a.ts", source, rules, "after")).toBe("state === (5 satisfies Enum.X)");
  expect(() => adaptSource("a.ts", source, rules, "before")).toThrow("Ambiguous");
  for (const bad of ["", source + source])
    expect(() => adaptSource("a.ts", bad, rules, "after")).toThrow("Ambiguous");
});

test("new Vue aliases require exactly one new module reference", () => {
  const rules = { "@scope/menu": { addedImport: "@scope/menu-vue" } };
  const source = "import type { Menu } from '@scope/menu'\n";
  expect(adaptSource("menu.ts", "", rules, "before")).toBe("");
  expect(adaptSource("menu.ts", source, rules, "after")).toBe(source.replace("menu", "menu-vue"));
  expect(() => adaptSource("menu.ts", source, rules, "before")).toThrow("Ambiguous");
  for (const invalid of ["", source + source, "// " + source])
    expect(() => adaptSource("menu.ts", invalid, rules, "after")).toThrow("Ambiguous");
});

test("removing a production stylesheet requires migrating both retained Vue consumers", async () => {
  const { retainedImports } = await import("../src/overlay.ts");
  const dir = "experimental/client-ui-connectors/src/client";
  const path = `${dir}/ConnectorsTab.module.css`;
  const remove = { path, before: "old", after: null };
  const root = resolve(FRONTEND_ROOT, "dsh-packages");
  const consumers = ["ConnectorPage.tsx", "ConnectorsTab.tsx"].map((name) => `${dir}/${name}`);
  expect(retainedImports(root, [remove]).toSorted()).toEqual(
    consumers.map((file) => `retained import: ${file} -> ${path}`),
  );
  expect(
    retainedImports(root, [
      remove,
      ...consumers.map((file) => ({
        path: file,
        before: "old",
        after: "new",
        content: "export {}",
      })),
    ]),
  ).toEqual([]);
});

test("retained Vue tests cannot silently pass obsolete fixture arguments", async () => {
  const { retainedImports } = await import("../src/overlay.ts");
  const fs = await import("node:fs");
  const root = fs.mkdtempSync(resolve((await import("node:os")).tmpdir(), "fixture-contract-"));
  try {
    const dir = "experimental/example/tests";
    fs.mkdirSync(resolve(root, dir), { recursive: true });
    const path = dir + "/fixture.ts";
    fs.writeFileSync(
      resolve(root, path),
      "export function removed(a=true, waiting=false, opts={}) {}",
    );
    const consumer = dir + "/panel.client.spec.tsx";
    fs.writeFileSync(
      resolve(root, consumer),
      `import {removed as row} from './fixture.js'; row(true,false,{});`,
    );
    const check = (content: string) =>
      retainedImports(root, [{ path, before: "old", after: "new", content }]);
    expect(check("export function removed(a=true, opts={}) {}").join()).toContain("TS2554");
    expect(check("export const other=1").join()).toContain("TS2305");
    expect(check("export function removed(a=true,b=false,c={},d=false) {}")).toEqual([]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("type-only exports satisfy erased imports but never runtime uses", async () => {
  const { classifyPlannedTest } = await import("../src/overlay.ts");
  const path = resolve(
    FRONTEND_ROOT,
    "dsh-packages/experimental/client-ui-forge/tests/client-fixtures.client.ts",
  );
  const dep = "@deepseek-ai/dsh-experimental-forge-session/types";
  const check = (source: string) => classifyPlannedTest(path, source, new Map());
  const erased = `import type { BindingOrigin } from '${dep}';`;
  expect(check(erased)).toBe("candidate");
  expect(check(`export type { BindingOrigin } from '${dep}'`)).toBe("candidate");
  expect(check(`import type { X } from '${dep}/unknown'`)).toBe("missing-import");
  for (const use of [
    `import '${dep}'`,
    `import { X } from '${dep}'`,
    `void import('${dep}')`,
    `require('${dep}')`,
  ])
    expect(check(erased + use)).toBe("missing-import");
});

test("only exact reviewed test imports can wait for installation", async () => {
  const { classifyPlannedTest } = await import("../src/overlay.ts");
  const path = resolve("tests/migration.spec.tsx");
  const dep = "@deepseek-ai/dsh-planned-example";
  const check = (source: string) =>
    classifyPlannedTest(path, source, new Map(), new Set(), () => null, new Set([dep]));
  expect(check(`import '${dep}'`)).toBe("candidate");
  expect(check(`import '${dep}/unknown'`)).toBe("missing-import");
  expect(check(`import '${dep}'; import './missing.ts'`)).toBe("missing-import");
  expect(check(`import '${dep}'; const x=<View />`)).toBe("review-jsx");
  expect(classifyPlannedTest(path, `import '${dep}'`, new Map())).toBe("missing-import");
});

test("implicit upstream JSX needs review, but TSX render functions and markup strings do not", async () => {
  const { classifyPlannedTest } = await import("../src/overlay.ts");
  const check = (source: string, name = "view.spec.tsx") =>
    classifyPlannedTest(resolve(name), source, new Map());
  expect(check("const view = () => <Widget />")).toBe("review-jsx");
  expect(check("render(<></>)", "view.jsx")).toBe("review-jsx");
  expect(check(`const view = () => h('div', '<Widget />')`)).toBe("candidate");
  expect(check("const id = <T>(x:T) => x", "helper.ts")).toBe("candidate");
});

test("mapped tests retain prior adaptations across reviewed updates and removals", async () => {
  const { testMappings } = await import("../src/overlay.ts");
  const path = "client/a/tests/mount.spec.ts";
  const testImports = { renderer: "vue" };
  const first = { path, before: null, after: "v1", testImports };
  const second = { path, before: "v1", after: "v2" };
  expect(testMappings([first], path, "v1", undefined)).toEqual({
    previous: testImports,
    next: testImports,
  });
  expect(testMappings([first, second], path, "v2", { path, before: "v2", after: null })).toEqual({
    previous: testImports,
    next: testImports,
  });
  expect(testMappings([first], path, "v1", { ...second, testImports: {} })).toEqual({
    previous: testImports,
    next: {},
  });
  expect(testMappings([first], path, "unrelated", undefined).previous).toBeUndefined();
  expect(testMappings([first], path + "x", "v1", undefined).previous).toBeUndefined();
  expect(testMappings([first], path, null, first).previous).toBeUndefined();
});

test("only module specifiers are adapted, preserving test assertions and comments", () => {
  const source = [
    "// import 'old'",
    "import { SlotRegistry } from 'old'",
    "export type { Surface } from 'old'",
    "expect('old').toBe('old')",
    "const module = import('old')",
  ].join("\n");
  const mapped = mapTestImports(source, { old: "vue" });
  expect(mapped).toBe(
    source.replaceAll("from 'old'", "from 'vue'").replace("import('old')", "import('vue')"),
  );
  expect(mapTestImports(mapped, { old: "vue" })).toBe(mapped);
});

test("new tests resolve fixtures in the same reviewed batch but not removed fixtures", async () => {
  const { classifyPlannedTest } = await import("../src/overlay.ts");
  const path = resolve("tests/new.spec.ts");
  const fixture = resolve("tests/same-batch.ts");
  const source = "import { feed } from './same-batch.ts'";
  expect(classifyPlannedTest(path, source, new Map([[fixture, true]]))).toBe("candidate");
  expect(classifyPlannedTest(path, source, new Map([[fixture, false]]))).toBe("missing-import");
  expect(classifyPlannedTest(path, source, new Map())).toBe("missing-import");
});

test("check static file URL reads independently of package resolution", async () => {
  const { classifyPlannedTest } = await import("../src/overlay.ts");
  const path = resolve("fixture-cua/tests/disclosure.spec.ts");
  const asset = "../assets/computer-use.md";
  const fixture = resolve("fixture-cua/assets/computer-use.md");
  const base = ["import", "meta", "url"].join(".");
  const read = `readFileSync(new URL('${asset}', ${base}), 'utf8')`;
  const missing = new Set<string>();
  expect(
    classifyPlannedTest(path, `import '@example/missing-skill'; ${read}`, new Map(), missing),
  ).toBe("missing-import");
  expect([...missing]).toEqual(["@example/missing-skill", asset]);
  expect(classifyPlannedTest(path, read, new Map([[fixture, true]]))).toBe("candidate");
  expect(classifyPlannedTest(path, read, new Map([[fixture, false]]))).toBe("missing-import");
  expect(
    classifyPlannedTest(path, `// ${read}\nnew URL('./out', import.meta.url)`, new Map()),
  ).toBe("candidate");
});

test("report every unresolved import exactly once, excluding planned additions", async () => {
  const { classifyPlannedTest } = await import("../src/overlay.ts");
  const missing = new Set<string>();
  const plan = new Map([
    [resolve("tests/added.ts"), true],
    [resolve("tests/removed.ts"), false],
  ]);
  const source = `import './added.ts'; import './removed.ts'; import './missing.ts'; import('./removed.ts')`;
  expect(classifyPlannedTest(resolve("tests/new.spec.ts"), source, plan, missing)).toBe(
    "missing-import",
  );
  expect([...missing]).toEqual(["./removed.ts", "./missing.ts"]);
});

test("preflight honors the test runner source aliases but rejects planned removals", async () => {
  const { classifyPlannedTest } = await import("../src/overlay.ts");
  const root = resolve(import.meta.dirname, "../../..");
  const path = resolve(root, "dsh-packages/client/ui-conversation/tests/sample.ts");
  const source = "import '@deepseek-ai/dsh-client-test-runtime'";
  expect(classifyPlannedTest(path, source, new Map())).toBe("candidate");
  const target = resolve(root, "dsh-packages/test-support/client-runtime/src/index.ts");
  expect(classifyPlannedTest(path, source, new Map([[target, false]]))).toBe("missing-import");
});

test("DOM-only testing helpers need review, not React exclusion or automatic approval", () => {
  const lib = "@testing-library/react";
  const source = `import {fireEvent as fire, waitFor} from '${lib}'`;
  expect(classifyTest(source, () => true)).toBe("port-dom");
  expect(classifyTest(mapTestImports(source, { [lib]: "@testing-library/dom" }), () => true)).toBe(
    "candidate",
  );
  for (const extra of [
    `import {render} from '${lib}'`,
    `import * as rtl from '${lib}'`,
    `import '${lib}'`,
    `import('${lib}')`,
    `import 'react'`,
    `export {fireEvent} from '${lib}'`,
    `import {render as fireEvent} from '${lib}'`,
    `const view = <div/>`,
  ]) {
    expect(classifyTest(`${source}; ${extra}`, () => true)).toBe("port-react");
  }
});

test("applicability follows imports, not a TSX suffix or comments", () => {
  expect(classifyTest("import {render} from '@testing-library/react'", () => true)).toBe(
    "port-react",
  );
  expect(classifyTest("const x = import('react-dom/client')", () => true)).toBe("port-react");
  expect(classifyTest("import {x} from './missing.ts'", () => false)).toBe("missing-import");
  expect(classifyTest("// import 'react'\nimport {h} from 'vue'", () => true)).toBe("candidate");
});

test("retire only pristine tests when the reviewed upstream path disappears", () => {
  const review = { path: "client/a/tests/old.spec.ts", before: "old", after: null };
  expect(approvedUpdate(review, review.path, "old", null, "mapped", "mapped")).toBe(true);
  expect(approvedUpdate(review, review.path, "old", null, "edited", "mapped")).toBe(false);
  expect(approvedUpdate(review, review.path, "old", null, "old", "mapped")).toBe(false);
  expect(approvedUpdate(review, review.path, "old", null, "old")).toBe(true);
  expect(approvedUpdate(review, review.path, "old", null, "vue")).toBe(false);
  expect(approvedUpdate(review, review.path, "old", null, null)).toBe(false);
  expect(approvedUpdate(review, review.path, "old", "new", "old")).toBe(false);
});

test("reviewed additions must not overwrite an existing local test", () => {
  const review = { path: "a/tests/demo.spec.ts", before: null, after: "new" };
  expect(approvedUpdate(review, review.path, null, "new", null)).toBe(true);
  expect(approvedUpdate(review, review.path, null, "new", "local")).toBe(false);
});

test("an approval only applies to the reviewed path and exact blob pair", () => {
  const review = { path: "client/a/src/view.css", before: "old", after: "new" };
  expect(approvedUpdate(review, review.path, "old", "new", "old")).toBe(true);
  expect(approvedUpdate(review, review.path, "old", "new", "custom")).toBe(false);
  expect(approvedUpdate(review, review.path, "old", "later", "old")).toBe(false);
  expect(approvedUpdate(review, "client/b/src/view.css", "old", "new", "old")).toBe(false);
});

test("only pristine overlay paths follow modifications and removals", () => {
  expect(overlayAction("a", "b", "a")).toBe("update");
  expect(overlayAction("a", "b", "b")).toBe("current");
  expect(overlayAction("a", null, "a")).toBe("remove");
  expect(overlayAction("a", null, "custom")).toBe("review");
  expect(overlayAction("a", "b", null)).toBe("omitted");
  expect(overlayAction(null, "b", null)).toBe("addition");
  expect(overlayAction(null, "b", "custom")).toBe("review");
});
