import { expect, test } from "vite-plus/test";
import { classifyPackageChanges } from "../src/diff-baseline.ts";

test("manifest similarity cannot hide package removal and creation", () => {
  const result = classifyPackageChanges([
    "R055\tpackages/client/ui-workflow-run/package.json\tpackages/client/input-trigger/package.json",
    "M\tpackages/client/ui-input-trigger/package.json",
    "A\tpackages/client/input-trigger/tests/fixture/package.json",
  ]);
  expect(result.lifecycle).toEqual([
    "D\tpackages/client/ui-workflow-run/package.json",
    "A\tpackages/client/input-trigger/package.json",
  ]);
  expect(result.tests).toHaveLength(1);
});

test("report cross-package transfers and test lifecycle including helpers", () => {
  const moved = "R094\tpackages/client/a/tests/menu.ts\tpackages/client/b/tests/menu.ts";
  const source = "R100\tpackages/client/a/src/core.ts\tpackages/client/b/src/core.ts";
  const tests = [
    moved,
    "A\tpackages/new/a/src/a.spec.tsx",
    "D\tpackages/new/a/tests/data.json",
    "M\tpackages/new/a/test/setup.ts",
  ];
  const result = classifyPackageChanges([...tests, source, "M\tpackages/client/a/src/latest.ts"]);
  expect(result.tests).toEqual(tests);
  expect(result.transfers).toEqual([moved, source]);
});
