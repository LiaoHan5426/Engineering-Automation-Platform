import { expect, test } from "vite-plus/test";
import { reviewBase, assertImportTarget } from "../src/policy.ts";

test("a pending import can be replayed but not overwritten by a second upgrade", () => {
  const lock = { acceptedCommit: "accepted", importedCommit: "pending" };
  expect(reviewBase(lock)).toBe("accepted");
  expect(() => assertImportTarget(lock, "pending")).not.toThrow();
  expect(() => assertImportTarget(lock, "later")).toThrow("pending");
  expect(() => assertImportTarget({ ...lock, acceptedCommit: "pending" }, "later")).not.toThrow();
  expect(reviewBase({ importedCommit: "legacy" })).toBe("legacy");
});
