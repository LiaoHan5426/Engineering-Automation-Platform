import { test, expect } from "vite-plus/test";
import { readFileSync } from "node:fs";
import { UPSTREAM_LOCK } from "../src/paths.ts";
import { formatBaseline } from "../src/lock-format.ts";

test("baseline writes round-trip the project formatter and keep unknown fields", () => {
  const text = readFileSync(UPSTREAM_LOCK, "utf8").replaceAll("\r\n", "\n");
  const lock = JSON.parse(text);
  expect(formatBaseline(UPSTREAM_LOCK, lock)).toEqual(text);
  const next = { ...lock, status: "pending-review", extra: ["test"] };
  expect(JSON.parse(formatBaseline(UPSTREAM_LOCK, next))).toEqual(next);
});
