import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Vitest accepts unmatched filters when another filter matches. Check each file.
export function runReplaySuites(cwd, specs, report) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith("VITEST")) delete env[key];
  execFileSync(
    "vp",
    [
      "test",
      "run",
      "--config",
      "vitest.config.ts",
      "--maxWorkers=2",
      "--reporter=default",
      "--reporter=json",
      `--outputFile.json=${report}`,
      ...specs,
    ],
    { cwd, env, stdio: "inherit" },
  );
  const { testResults } = JSON.parse(readFileSync(report, "utf8"));
  const passed = new Set(
    testResults
      .filter(
        (result) =>
          result.status === "passed" &&
          result.assertionResults.some((test) => test.status === "passed"),
      )
      .map((result) => resolve(cwd, result.name)),
  );
  for (const spec of specs)
    assert.ok(passed.has(resolve(cwd, spec)), `Replay did not exercise ${spec}`);
}
