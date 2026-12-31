import { expect, test } from "vite-plus/test";
import { webPatch, usesReactRuntime } from "../src/web-patch.ts";

test("checks runtime imports and JSX rather than treating every TSX file as React", () => {
  expect(usesReactRuntime("view.tsx", "import { h } from 'vue'; h('main')")).toBe(false);
  expect(usesReactRuntime("view.tsx", "export const view = <main />")).toBe(true);
  expect(usesReactRuntime("view.ts", "import type { ReactNode } from 'react'")).toBe(false);
  expect(usesReactRuntime("view.ts", "import { createElement } from 'react'")).toBe(true);
  expect(usesReactRuntime("view.ts", "void import('react-dom/client')")).toBe(true);
  expect(usesReactRuntime("view.js", "require('react/jsx-runtime')")).toBe(true);
  expect(usesReactRuntime("view.ts", "// import 'react'")).toBe(false);
});
import { verifyWebRows } from "../src/verify-overrides.ts";
import { FRONTEND_ROOT } from "../src/paths.ts";

test("blocks a new React row and a removed disabled ID before importing", () => {
  const plugins = new Map([["react-plugin", { usesReact: true }]]);
  const check = (patch: string) =>
    verifyWebRows(
      FRONTEND_ROOT,
      "- insert: [{id: ui-new, name: react-plugin}]",
      patch,
      new Set(),
      new Set(),
      plugins,
    );
  expect(() => check("[]")).toThrow("ui-new -> react-plugin");
  expect(() => check("- {id: ui, disabled: true}")).toThrow("stale disabled");
  expect(() => check("- {id: ui-new, disabled: true}")).not.toThrow();
});

test("reads exact Cordis row IDs independently of field order and nested config", () => {
  const patch = webPatch(`
- insert:
    - name: '@deepseek-ai/dsh-example'
      config: { id: wrong, name: ignored }
      id: 'ui-example-long'
- { disabled: true, id: ui-other }
`);
  expect(patch.ids.has("ui-example")).toBe(false);
  expect(patch.inserted).toEqual([{ id: "ui-example-long", name: "@deepseek-ai/dsh-example" }]);
  expect([...patch.disabled]).toEqual(["ui-other"]);
});

test("reads nested group config rows and !!js tags from Cordis patches", () => {
  const patch = webPatch(`
- insert:
    - id: cua-runtime
      name: '@deepseek-ai/dsh-cua/runtime-group'
      group: true
      disabled: !!js "process.platform !== 'win32'"
      config:
        - id: cua-animations
          name: '@deepseek-ai/dsh-cua-animations'
`);
  expect(patch.inserted).toEqual([
    { id: "cua-runtime", name: "@deepseek-ai/dsh-cua/runtime-group" },
    { id: "cua-animations", name: "@deepseek-ai/dsh-cua-animations" },
  ]);
  const plugins = new Map([["@deepseek-ai/dsh-cua-animations", { usesReact: true }]]);
  expect(() => verifyWebRows(FRONTEND_ROOT, patch, "[]", new Set(), new Set(), plugins)).toThrow(
    "cua-animations -> @deepseek-ai/dsh-cua-animations",
  );
});

test("malformed insertions cannot disappear from the Web checks", () => {
  expect(() => webPatch("- insert: [{id: missing}] ")).toThrow(/insert/);
});
