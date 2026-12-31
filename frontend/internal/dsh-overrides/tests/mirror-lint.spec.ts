import { createHash } from "node:crypto";
import { expect, test } from "vite-plus/test";
import { mirrorWarnings } from "@eap/oxlint-config";

test("only unchanged reviewed mirror files receive rule-specific warnings", () => {
  const file = "apps/example/tests/publish.spec.ts";
  const text = "expect(value).toThrow()\n";
  const row = {
    file,
    sha256: createHash("sha256").update(text).digest("hex"),
    rules: ["vitest/require-to-throw-message"],
  };
  const run = (source: string, path = file) =>
    mirrorWarnings([{ ...row, file: path }], ["apps/example"], () => source);
  expect(run(text.replace("\n", "\r\n"))).toEqual([
    { files: [file], rules: { "vitest/require-to-throw-message": "warn" } },
  ]);
  expect(run(text + "// changed")).toEqual([]);
  expect(run(text, "apps/other/tests/publish.spec.ts")).toEqual([]);
  expect(run(text, "apps/example/../other/index.ts")).toEqual([]);
  expect(run(text, "apps/example/**/*.ts")).toEqual([]);
});
